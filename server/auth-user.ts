// Usuario autenticado de cada peticion. Fuente unica: el token de Supabase (`Authorization: Bearer`).
// TRANSICION: mientras el cliente siga usando cookies, `getAuthUser` cae a la sesion antigua (express-session). Esa
// rama se borra junto con la sesion cuando el cliente ya mande el token (migracion a Supabase Auth, paso 6).
import { AUTH_CACHE_MS } from "./runtime";
import { type UserStatus } from "@shared/status";
import type { NextFunction, Request, Response } from "express";
import { MAIN_ADMIN_EMAIL } from "@shared/admin";
import type { User } from "@shared/schema";
import { storage } from "./storage";
import { bearerToken, verifySupabaseToken, type SupabaseClaims } from "./auth-token";

export type UserType = "admin" | "agent" | "student";
export type AuthUser = User & { userType: UserType };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Usuario autenticado por token (undefined = no se intento; null = token invalido o cuenta bloqueada). */
      authUser?: AuthUser | null;
    }
  }
}

export const userTypeOf = (u: { email: string; role?: string | null }): UserType =>
  u.email === MAIN_ADMIN_EMAIL ? "admin" : u.role === "agent" ? "agent" : "student";

// Un estado nuevo en USER_STATUSES obliga a escribir aqui su mensaje (si no, no compila).
const BLOCKED_MESSAGE: Record<Exclude<UserStatus, "active">, string> = {
  paused: "Tu cuenta está inactiva. Contacta a soporte para reactivarla.",
  suspended: "Tu cuenta está suspendida. Contacta a soporte.",
  deleted: "Esta cuenta fue eliminada.",
};

/** Mensaje si la cuenta no puede usar la app (pausada, suspendida, eliminada); null si esta bien. El admin principal nunca se bloquea. */
export function accountBlockedMessage(u: { email?: string; status?: UserStatus | null } | null | undefined): string | null {
  if (!u?.status || u.status === "active" || u.email === MAIN_ADMIN_EMAIL) return null;
  return BLOCKED_MESSAGE[u.status] ?? null;
}

const cache = new Map<string, { at: number; user: AuthUser | null }>();
const pendingUsers = new Map<string, Promise<AuthUser | null>>();

/** Fila de `users` de un usuario de Supabase: por `supabase_uid`; si no, por correo (y se enlaza); si no existe, se crea. */
async function provisionUser(claims: SupabaseClaims): Promise<User | null> {
  const meta = claims.user_metadata ?? {};
  // Foto del proveedor (Google): solo se usa si la cuenta aun no tiene una propia.
  const providerAvatar = meta.avatar_url || meta.picture || null;
  const email = claims.email?.toLowerCase().trim() || undefined;
  const existing = await storage.findSupabaseUser(claims.sub, email);
  if (existing) return resolveExistingUser(existing, claims.sub, providerAvatar);
  if (!email) return null;

  const created = await storage.createSupabaseUser({
    name: meta.full_name || meta.name || email.split("@")[0],
    email,
    university: "",
    country: "",
    whatsapp: "",
    password: null, // la contrasena vive en Supabase Auth
    rating: "0.0",
    tasksPublished: 0,
    tasksCompleted: 0,
    status: "active",
    supabaseUid: claims.sub,
    avatar: providerAvatar,
  });
  if (created) return created;

  const concurrent = await storage.findSupabaseUser(claims.sub, email);
  return concurrent ? resolveExistingUser(concurrent, claims.sub, providerAvatar) : null;
}

async function resolveExistingUser(user: User, uid: string, avatar: string | null): Promise<User | null> {
  if (user.supabaseUid === uid && (user.avatar || !avatar)) return user;
  return await storage.linkSupabaseUser(user, uid, avatar) ?? null;
}

/** Usuario autenticado de un token de acceso de Supabase; null si el token no vale o la cuenta esta bloqueada. */
export async function authUserFromToken(token: string, fresh = false): Promise<AuthUser | null> {
  const claims = await verifySupabaseToken(token);
  if (!claims) return null;
  const pending = pendingUsers.get(claims.sub);
  if (pending) return pending;
  const hit = cache.get(claims.sub);
  if (!fresh && hit && Date.now() - hit.at < AUTH_CACHE_MS) return hit.user;

  const load = provisionUser(claims).then((row) => {
    const user = row && !accountBlockedMessage(row) ? { ...row, userType: userTypeOf(row) } : null;
    if (pendingUsers.get(claims.sub) === load) {
      if (cache.size >= 1000) cache.delete(cache.keys().next().value!);
      cache.set(claims.sub, { at: Date.now(), user });
    }
    return user;
  }).finally(() => {
    if (pendingUsers.get(claims.sub) === load) pendingUsers.delete(claims.sub);
  });
  pendingUsers.set(claims.sub, load);
  return load;
}

/** Quita del cache a un usuario (tras cambiar su perfil, estado o rol) para que el cambio se vea ya. */
export function forgetAuthUser(supabaseUid: string | null | undefined) {
  if (!supabaseUid) return;
  cache.delete(supabaseUid);
  pendingUsers.delete(supabaseUid);
}

/** Middleware: si llega `Authorization: Bearer`, deja el usuario en `req.authUser`. No corta la peticion: los guardias deciden. */
export async function attachAuthUser(req: Request, _res: Response, next: NextFunction) {
  const token = bearerToken(req.headers.authorization);
  if (token) {
    try {
      req.authUser = await authUserFromToken(token, req.method === "GET" && req.path === "/api/user/current");
    } catch (error) {
      console.error("[AUTH] no se pudo resolver el usuario del token:", error);
      req.authUser = null;
    }
  }
  next();
}

/** Usuario autenticado de la peticion (token primero; sesion antigua solo durante la transicion). */
export function getAuthUser(req: Request): AuthUser | null {
  if (req.authUser) return req.authUser;
  if (req.authUser === null && bearerToken(req.headers.authorization)) return null; // token enviado pero invalido: no se cae a la cookie
  const legacy = (req as any).session?.user;
  return legacy ?? null;
}

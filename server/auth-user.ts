// Usuario autenticado de cada peticion. Fuente unica: el token de Supabase (`Authorization: Bearer`).
// TRANSICION: mientras el cliente siga usando cookies, `getAuthUser` cae a la sesion antigua (express-session). Esa
// rama se borra junto con la sesion cuando el cliente ya mande el token (migracion a Supabase Auth, paso 6).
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

/** Mensaje si la cuenta no puede usar la app (pausada, suspendida, eliminada); null si esta bien. El admin principal nunca se bloquea. */
export function accountBlockedMessage(u: { email?: string; status?: string | null } | null | undefined): string | null {
  if (!u || u.email === MAIN_ADMIN_EMAIL) return null;
  if (u.status === "paused") return "Tu cuenta está inactiva. Contacta a soporte para reactivarla.";
  if (u.status === "suspended") return "Tu cuenta está suspendida. Contacta a soporte.";
  if (u.status === "deleted") return "Esta cuenta fue eliminada.";
  return null;
}

const CACHE_MS = 15_000;
const cache = new Map<string, { at: number; user: AuthUser | null }>();

/** Fila de `users` de un usuario de Supabase: por `supabase_uid`; si no, por correo (y se enlaza); si no existe, se crea. */
async function provisionUser(claims: SupabaseClaims): Promise<User | null> {
  const meta = claims.user_metadata ?? {};
  // Foto del proveedor (Google): solo se usa si la cuenta aun no tiene una propia.
  const providerAvatar = meta.avatar_url || meta.picture || null;
  const withAvatar = async (user: User): Promise<User> => {
    if (user.avatar || !providerAvatar) return user;
    return (await storage.updateUser(user.id, { avatar: providerAvatar } as Partial<User>)) ?? { ...user, avatar: providerAvatar };
  };
  const bySub = await storage.getUserBySupabaseUid(claims.sub);
  if (bySub) return withAvatar(bySub);
  const email = claims.email?.toLowerCase().trim();
  if (!email) return null;
  const byEmail = await storage.getUserByEmail(email);
  if (byEmail) {
    const linked = (await storage.updateUser(byEmail.id, { supabaseUid: claims.sub } as Partial<User>)) ?? { ...byEmail, supabaseUid: claims.sub };
    return withAvatar(linked);
  }
  return storage.createUser({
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
  } as any);
}

/** Usuario autenticado de un token de acceso de Supabase; null si el token no vale o la cuenta esta bloqueada. */
export async function authUserFromToken(token: string): Promise<AuthUser | null> {
  const claims = await verifySupabaseToken(token);
  if (!claims) return null;
  const hit = cache.get(claims.sub);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.user;
  const row = await provisionUser(claims);
  const user = row && !accountBlockedMessage(row) ? { ...row, userType: userTypeOf(row) } : null;
  if (cache.size >= 1000) cache.delete(cache.keys().next().value!);
  cache.set(claims.sub, { at: Date.now(), user });
  return user;
}

/** Quita del cache a un usuario (tras cambiar su perfil, estado o rol) para que el cambio se vea ya. */
export function forgetAuthUser(supabaseUid: string | null | undefined) {
  if (supabaseUid) cache.delete(supabaseUid);
}

/** Middleware: si llega `Authorization: Bearer`, deja el usuario en `req.authUser`. No corta la peticion: los guardias deciden. */
export async function attachAuthUser(req: Request, _res: Response, next: NextFunction) {
  const token = bearerToken(req.headers.authorization);
  if (token) {
    try {
      req.authUser = await authUserFromToken(token);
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

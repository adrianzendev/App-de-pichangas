// Verificacion LOCAL del token de acceso de Supabase Auth (JWT): sin llamar a Supabase en cada peticion.
// - Proyectos con llaves asimetricas (por defecto en Supabase nuevo): se verifica con el JWKS publico del proyecto.
// - Proyectos con secreto compartido (HS256): se verifica con SUPABASE_JWT_SECRET.
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload } from "jose";

export interface SupabaseClaims extends JWTPayload {
  sub: string;
  email?: string;
  user_metadata?: { full_name?: string; name?: string; avatar_url?: string; picture?: string };
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksUrl = "";

function remoteKeys() {
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  if (!base) return null;
  const url = `${base}/auth/v1/.well-known/jwks.json`;
  if (!jwks || jwksUrl !== url) { jwks = createRemoteJWKSet(new URL(url)); jwksUrl = url; }
  return jwks;
}

/** Valida firma, vencimiento, audiencia ("authenticated") y emisor. Devuelve las claims o null si el token no es valido. */
export async function verifySupabaseToken(token: string): Promise<SupabaseClaims | null> {
  if (!token) return null;
  try {
    const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
    const options = { audience: "authenticated", ...(base ? { issuer: `${base}/auth/v1` } : {}) };
    const { alg } = decodeProtectedHeader(token);
    let payload: JWTPayload;
    if (alg === "HS256") {
      const secret = process.env.SUPABASE_JWT_SECRET;
      if (!secret) return null;
      ({ payload } = await jwtVerify(token, new TextEncoder().encode(secret), options));
    } else {
      const keys = remoteKeys();
      if (!keys) return null;
      ({ payload } = await jwtVerify(token, keys, options));
    }
    return payload.sub ? (payload as SupabaseClaims) : null;
  } catch {
    return null;
  }
}

/** Token de un header `Authorization: Bearer <jwt>`; null si no viene o no tiene ese formato. */
export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

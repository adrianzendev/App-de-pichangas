import { CURRENT_USER_PATH } from "@/lib/query-keys";
import { supabase, supabaseConfigured } from "@/lib/supabase";

const pendingCurrentUser = new Map<string, Promise<Response>>();

/** Token de acceso actual de Supabase (se renueva solo si esta por vencer); null si no hay sesion o Supabase no esta configurado. */
export async function getAccessToken(): Promise<string | null> {
  if (!supabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * `fetch` que manda el token de Supabase en `Authorization: Bearer`. Es la UNICA forma de llamar a /api desde el cliente.
 * TRANSICION: conserva `credentials: "include"` mientras el servidor acepte la sesion antigua (se quita en el paso 6).
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  const request = () => fetch(input, { credentials: "include", ...init, headers });
  if (input !== CURRENT_USER_PATH || !token || Object.keys(init).length !== 0) return request();

  // Cada consumidor necesita su propio cuerpo de respuesta.
  let pending = pendingCurrentUser.get(token);
  if (!pending) {
    pending = request().finally(() => pendingCurrentUser.delete(token));
    pendingCurrentUser.set(token, pending);
  }
  return (await pending).clone();
}

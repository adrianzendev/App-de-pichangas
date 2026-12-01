import { supabase, supabaseConfigured } from "@/lib/supabase";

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
  return fetch(input, { credentials: "include", ...init, headers });
}

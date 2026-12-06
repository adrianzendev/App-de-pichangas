import { CACHE_RETENTION_MS, STALE_DEFAULT_MS } from "@/lib/timings";
import { CACHED_USER_KEY } from "@/lib/storage-keys";
import { CURRENT_USER_KEY, CURRENT_USER_PATH } from "@/lib/query-keys";
import { QueryClient, QueryFunction } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { get, set, del } from "idb-keyval";
import { authFetch } from "@/lib/auth-fetch";

/**
 * Mensaje de error legible para una respuesta no-OK. Si el cuerpo es HTML (p.ej. la pagina
 * "502 Bad gateway" de Cloudflare cuando el servidor no responde) NO se muestra el HTML crudo
 * al usuario: se devuelve un texto en espanol. Si no es HTML: `${prefix}${cuerpo}`.
 *
 * @param {Response} res - Respuesta con `ok === false`.
 * @param {string} prefix - Prefijo para errores de texto plano/JSON (p.ej. `"404: "`).
 * @returns {Promise<string>} Texto apto para `new Error(...)` y toasts.
 */
export async function responseErrorMessage(res: Response, prefix = `${res.status}: `): Promise<string> {
  const text = (await res.text().catch(() => "")) || res.statusText;
  const isHtml = /^\s*<(!doctype|html|head|body)/i.test(text) || (res.headers.get("content-type") || "").includes("text/html");
  if (!isHtml) {
    // El servidor responde { message }: al usuario solo le llega ese texto, nunca el JSON crudo ni el codigo ("409: {...}").
    try {
      const parsed = JSON.parse(text) as { message?: unknown };
      if (typeof parsed?.message === "string" && parsed.message.trim()) return parsed.message;
    } catch { /* texto plano */ }
    return `${prefix}${text}`;
  }
  return res.status >= 502 && res.status <= 504 || (res.status >= 520 && res.status <= 530)
    ? "El servidor no responde en este momento. Intenta de nuevo en unos minutos."
    : "No se pudo completar la solicitud. Intenta de nuevo.";
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    throw new Error(await responseErrorMessage(res));
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const headers: Record<string, string> = {};

  let body: string | FormData | undefined;
  
  if (data instanceof FormData) {
    body = data;
  } else if (data) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(data);
  }

  const res = await authFetch(url, { method, headers, body });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const queryKeyStr = queryKey.join("/");
    
    try {
      const res = await authFetch(queryKeyStr as string);

      if (unauthorizedBehavior === "returnNull" && res.status === 401) {
        // A 401 right after login can be a transient session-store race,
        // not a real logout — confirm once more before giving up, since
        // callers treat null as "confirmed logged out" and redirect on it.
        if (queryKeyStr === CURRENT_USER_PATH) {
          await new Promise((r) => setTimeout(r, 400));
          const retryRes = await authFetch(queryKeyStr);
          if (retryRes.ok) {
            const data = await retryRes.json();
            localStorage.setItem(CACHED_USER_KEY, JSON.stringify(data));
            return data;
          }
          localStorage.removeItem(CACHED_USER_KEY);
        }
        return null;
      }

      // 403 en el panel: el usuario guardado en cache (IndexedDB / localStorage) no coincide con la sesion real.
      // Se vuelve a pedir; si ya no es admin, el panel lo manda a /play en vez de quedarse en "Revisa tu conexion".
      if (res.status === 403 && queryKeyStr.startsWith("/api/admin")) {
        void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
      }

      await throwIfResNotOk(res);
      const data = await res.json();

      // Cache user data for offline resilience
      if (queryKeyStr === CURRENT_USER_PATH && data) {
        localStorage.setItem(CACHED_USER_KEY, JSON.stringify(data));
      }
      
      return data;
    } catch (error) {
      // Network error (no WiFi, offline, etc.)
      // For user/current, return cached session instead of failing
      if (queryKeyStr === CURRENT_USER_PATH) {
        const cachedUser = localStorage.getItem(CACHED_USER_KEY);
        if (cachedUser) {
          console.debug('[SESSION] Using cached session due to network error');
          return JSON.parse(cachedUser);
        }
      }
      // Re-throw for other queries
      throw error;
    }
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "returnNull" }), // Don't throw on 401, return null
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: STALE_DEFAULT_MS,
      gcTime: CACHE_RETENTION_MS,
      retry: 1, // Allow one retry
      // Sin red la consulta se PAUSA (no falla ni reintenta: sin bucles que gasten bateria) y se
      // reanuda sola al volver la conexion (refetchOnReconnect). Estado de red: onlineManager.
      networkMode: "online",
    },
    mutations: {
      retry: false,
      // Igual que las consultas: una mutacion hecha sin red queda pausada (isPaused) y se envia al volver
      // la conexion. Un mensaje enviado offline se queda en "enviando" y no dispara onError hasta entonces.
      networkMode: "online",
    },
  },
});

export const persister = createAsyncStoragePersister({
  storage: { getItem: get, setItem: set, removeItem: del },
});

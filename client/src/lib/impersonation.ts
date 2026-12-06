import { SLOW_POLL_MS } from "@/lib/timings";
import { CURRENT_USER_KEY } from "@/lib/query-keys";
import { clearAccountState } from "@/lib/logout";
import { queryClient } from "@/lib/queryClient";
import { ADMIN_ROUTES, ROUTES } from "@/lib/routes";
import { authFetch } from "@/lib/auth-fetch";

// La cookie de sesion es la misma en todas las pestanas: si una cambia de cuenta, las demas seguirian mostrando la
// cuenta anterior mientras actuan con la nueva. Se avisa a las otras para que recarguen (quien envia no recibe su aviso).
const sessionChannel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("pichanguito-session");
if (sessionChannel) sessionChannel.onmessage = () => window.location.reload();

// Entrar o salir de "ver como": el servidor cambia la sesion, se borra todo el estado local de la cuenta anterior
// (cache, IndexedDB, cached_user_session) y la recarga dura reinicia el WebSocket. Lanza con el mensaje del servidor si falla.
async function switchSession(url: string, to: string): Promise<void> {
  const res = await authFetch(url, { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? "No se pudo cambiar de cuenta");
  }
  await clearAccountState();
  sessionChannel?.postMessage("session-switched");
  window.location.href = to;
}

export const startImpersonation = (userId: string) => switchSession(`/api/admin/impersonate/${userId}`, ROUTES.root);
export const stopImpersonation = () => switchSession("/api/admin/impersonate/stop", ADMIN_ROUTES.players);

export const isImpersonating = (): boolean =>
  !!queryClient.getQueryData<{ impersonating?: boolean }>(CURRENT_USER_KEY)?.impersonating;

// Al impersonar no hay WebSocket (marcaria al usuario real como conectado): el chat se refresca consultando.
export const chatPollInterval = (normal: number | false): number | false => (isImpersonating() ? SLOW_POLL_MS : normal);

import { MINUTE_MS } from "@shared/time";
import { PLAY_ROUTES } from "@/lib/routes";

// Destino tras iniciar sesion: quien abre un partido sin sesion cae en /login y, al entrar, debe volver a ese partido.
// Va en sessionStorage (no en la URL) para que tambien sobreviva al login con Google (salida a otro dominio y vuelta).
const KEY = "post_login_next";
const MAX_AGE_MS = 30 * MINUTE_MS;

/** Solo rutas internas de /play (nunca `//otro-sitio` ni URLs completas). */
const isSafe = (p: string) => p.startsWith(PLAY_ROUTES.feed) && !p.startsWith("//") && !p.includes("://");

/** Guarda la ruta a la que volver despues de iniciar sesion. */
export function rememberPostLogin(path: string) {
  if (!isSafe(path) || path === PLAY_ROUTES.feed) return;
  try { sessionStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* sin almacenamiento: se va al feed */ }
}

/** Ruta guardada (si es reciente y segura) o `fallback`; se borra al leerla. */
export function consumePostLogin(fallback: string = PLAY_ROUTES.feed): string {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return fallback;
    const { path, at } = JSON.parse(raw) as { path: string; at: number };
    return isSafe(path) && Date.now() - at < MAX_AGE_MS ? path : fallback;
  } catch {
    return fallback;
  }
}

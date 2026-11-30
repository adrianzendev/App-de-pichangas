import { PLAY_ROUTES } from "@/lib/routes";

// "Volver" del detalle de un partido: lleva a la pantalla de lista desde la que se abrio (Explorar, Mis entradas, Chats o
// Organizar). Si el detalle se abrio directo (enlace, recarga) no hay origen y vuelve a Explorar, nunca a una pantalla
// cualquiera del historial del navegador.
const LIST_ROUTES: readonly string[] = [PLAY_ROUTES.feed, PLAY_ROUTES.mine, PLAY_ROUTES.chats, PLAY_ROUTES.host];
let origin: string | null = null;

/** Se llama en cada cambio de ruta: solo recuerda las pantallas de lista. */
export function rememberListRoute(path: string) {
  if (LIST_ROUTES.includes(path)) origin = path;
}

/** A donde vuelve el boton "Volver" del detalle. */
export const backTarget = (): string => origin ?? PLAY_ROUTES.feed;

// Aviso antes de salir de una pantalla con algo pendiente (p. ej. entradas reservadas sin pagar). La pantalla registra su guardia
// con `setLeaveGuard`; los botones "Volver" pasan por `leaveWith`. La guardia devuelve true si mostro el aviso: entonces
// `go` solo se ejecuta cuando la persona elige salir.
type LeaveGuard = (go: () => void) => boolean;
let leaveGuard: LeaveGuard | null = null;

export function setLeaveGuard(guard: LeaveGuard | null) {
  leaveGuard = guard;
}

/** Ejecuta `go` (navegar) salvo que haya una guardia activa que pida confirmar antes. */
export function leaveWith(go: () => void) {
  if (leaveGuard?.(go)) return;
  go();
}

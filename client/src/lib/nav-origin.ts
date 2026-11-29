import { PLAY_ROUTES } from "@/lib/routes";

// "Volver" del detalle de un partido: lleva a la pantalla de lista desde la que se abrio (Explorar, Mis pichangas, Chats o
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

// Fuente unica de las rutas de la app (en ingles). La UI sigue en espanol: las etiquetas viven en cada pantalla.
//
// Las rutas antiguas de partidos (LEGACY_ROUTES) siguen vivas como redirecciones: enlaces de invitacion ya compartidos
// las contienen. No borrarlas.
//
// NO renombrar `/auth/callback`, `/reset-password` ni `/forgot-password`: Supabase (OAuth y recuperacion de
// contrasena) tiene esas URLs en su lista de redirecciones permitidas.

export const ROUTES = {
  /** Pagina principal publica (landing). La app de partidos vive en /play (PLAY_ROUTES.feed). */
  root: "/",
  login: "/login",
  register: "/register",
  // Paginas publicas (las tiendas exigen una URL): politica de privacidad, terminos y como eliminar la cuenta.
  privacy: "/privacy",
  terms: "/terms",
  deleteAccount: "/delete-account",
  /** Enlace de un solo uso del correo para definir la contrasena (cuenta nueva o restablecer). */
  activateAccount: "/activate-account",
} as const;

/** Un partido para armar su URL: con titulo sale legible (`/play/loza-wanchaq-tarde-b09bc189`); solo con el id, `/play/b09bc189`. */
export type MatchRef = string | { id: string; title: string };
/** Segmentos de /play que no son partidos. */
export const PLAY_RESERVED = ["mine", "chats", "profile", "host"] as const;
export function matchSlug(m: MatchRef): string {
  const id = (typeof m === "string" ? m : m.id).slice(0, 8);
  if (typeof m === "string") return id;
  const words = m.title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/g, "");
  return words ? `${words}-${id}` : id;
}
/** Id corto (8 caracteres) de un segmento `slug-id8`; si no tiene ese formato se devuelve igual (id completo o solo id8). */
export const matchIdFromParam = (param: string) => /-([0-9a-f]{8})$/.exec(param)?.[1] ?? param;

/** Pichangas: perfil del jugador que busca partidos. `/` y `/play` abren el feed. */
export const PLAY_ROUTES = {
  feed: "/play",
  mine: "/play/mine",
  /** Chats: un chat por pichanga (lista + conversacion). */
  chats: "/play/chats",
  chat: (m: MatchRef) => `/play/chats/${matchSlug(m)}`,
  /** Chat general: todos los jugadores. */
  chatGeneral: "/play/chats/general",
  profile: "/play/profile",
  /** Perfil de host: mis partidos organizados y crear uno nuevo. */
  host: "/play/host",
  /** Crear un partido (pagina, no dialogo). */
  hostNew: "/play/host/new",
  match: (m: MatchRef) => `/play/${matchSlug(m)}`,
  /** Pase digital + chat del equipo: la pantalla que se abre despues de anotarse. */
  pass: (m: MatchRef) => `/play/${matchSlug(m)}/pass`,
  /** Confirmar y pagar: paso final antes del pase (pago simulado por ahora). */
  pay: (m: MatchRef) => `/play/${matchSlug(m)}/pay`,
} as const;
export const PLAY_PATTERNS = {
  chat: "/play/chats/:id",
  match: "/play/:id",
  pass: "/play/:id/pass",
  pay: "/play/:id/pay",
} as const;

/** Pichangas: panel del administrador. */
export const ADMIN_ROUTES = {
  overview: "/panel",
  matches: "/panel/matches",
  payments: "/panel/payments",
  accounts: "/panel/accounts",
  venues: "/panel/venues",
  players: "/panel/players",
  hosts: "/panel/hosts",
  goalkeepers: "/panel/goalkeepers",
  admins: "/panel/admins",
  rules: "/panel/rules",
  geo: "/panel/geo",
  filters: "/panel/filters",
} as const;

export const ADMIN_PATTERNS = {
  section: "/panel/:section",
  item: "/panel/:section/:id",
} as const;

/** Rutas de autenticacion: NO renombrar (estan en la lista de Redirect URLs de Supabase). */
export const AUTH_ROUTES = {
  callback: "/auth/callback",
  resetPassword: "/reset-password",
  forgotPassword: "/forgot-password",
} as const;

/** Ruta antigua de un partido -> ruta actual. Conservan `:id`, la query y el hash al redirigir. */
export const LEGACY_ROUTES: Readonly<Record<string, string>> = {
  // Pichangas: formatos anteriores de la URL de un partido (/play/match/<uuid>, /play/m/<uuid>).
  "/play/match/:id": PLAY_PATTERNS.match,
  "/play/match/:id/pass": PLAY_PATTERNS.pass,
  "/play/match/:id/pay": PLAY_PATTERNS.pay,
  "/play/m/:id": PLAY_PATTERNS.match,
  "/play/m/:id/pass": PLAY_PATTERNS.pass,
  "/play/m/:id/pay": PLAY_PATTERNS.pay,
  // Panel del administrador: antes vivia en /admin/play[/seccion].
  "/admin/play": ADMIN_ROUTES.overview,
  "/admin/play/:section": ADMIN_PATTERNS.section,
};


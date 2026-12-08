import { DAY_MS, MINUTE_MS } from "@shared/time";
import { CHAT_POLL_MS, CHAT_STALE_MS, STALE_DEFAULT_MS, STALE_LONG_MS, STALE_SHORT_MS } from "@/lib/timings";
import { invalidateMatches } from "@/lib/query-keys";
import { prepareImage } from "@/lib/image-upload";
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { PLAY_ROUTES } from "@/lib/routes";
import { seatNumber } from "@/lib/squad";
import { LIMA_TZ } from "@/lib/date-format";
import { HOLD_MINUTES, PLAYER_AGE_MAX, PLAYER_AGE_MIN } from "@shared/limits";

// Tipos y textos de las pichangas. Los valores (futbol_7, recreativo...) son los del servidor (shared/schema.ts).

export interface Venue {
  id: string;
  name: string;
  district: string;
  city: string;
  address: string | null;
  surface: string;
  pricePerHour: string | null;
  phone?: string | null;
  /** Coordenadas (se usan para el boton GPS del pase); null = solo hay direccion. */
  latitude?: string | null;
  longitude?: string | null;
  /** Fotos de la cancha (URLs); vacio = sin foto. */
  photos?: string[] | null;
}

/** Posiciones de juego (mismos valores que el servidor: shared/schema.ts PLAYER_POSITIONS). */
export const POSITION_OPTIONS = [
  { value: "portero", label: "Guardameta" },
  { value: "defensa", label: "Defensa" },
  { value: "mediocampista", label: "Mediocampista" },
  { value: "delantero", label: "Delantero" },
] as const;
export const SEX_OPTIONS = [
  { value: "hombre", label: "Hombre" },
  { value: "mujer", label: "Mujer" },
  { value: "otro", label: "Otro" },
] as const;
export type PlayerGender = (typeof SEX_OPTIONS)[number]["value"];
export type PlayerPosition = (typeof POSITION_OPTIONS)[number]["value"];
export { PLAYER_AGE_MAX, PLAYER_AGE_MIN };

/** Fechas de nacimiento aceptadas ("YYYY-MM-DD"): jugadores de PLAYER_AGE_MIN a PLAYER_AGE_MAX anos. */
export const birthDateRange = () => {
  const now = new Date();
  const at = (years: number) => `${now.getFullYear() - years}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return { min: at(PLAYER_AGE_MAX), max: at(PLAYER_AGE_MIN) };
};

export interface PlayerProfile {
  /** Fecha de nacimiento "YYYY-MM-DD" (la edad se calcula; guardar la fecha evita que quede desactualizada). */
  birthDate: string | null;
  position: PlayerPosition | null;
  /** Datos personales opcionales. */
  alias: string | null;
  gender: PlayerGender | null;
  region: string | null;
  province: string | null;
  district: string | null;
  bio: string | null;
  /** Perfil de host: puede crear y organizar partidos. */
  isHost: boolean;
}

/** Fecha de nacimiento y posicion del jugador (guardadas en la base, tabla player_profiles). */
export function usePlayerProfile(enabled = true) {
  return useQuery<PlayerProfile>({ queryKey: ["/api/player/profile"], enabled });
}

export interface MatchSummary {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  durationMinutes: number;
  format: string;
  level: string;
  gender: string;
  maxPlayers: number;
  pricePerPlayer: string;
  status: string;
  organizerId: string;
  /** Cuando se creo el partido (ISO); alimenta la etiqueta "Nuevo". */
  createdAt?: string | null;
  organizerName: string;
  /** Foto de perfil del organizador (URL); null = sin foto, se usan las iniciales. */
  organizerAvatar?: string | null;
  /** Portadas del partido (URLs; la primera es la principal). Vacio = se usan las fotos de la cancha. */
  photos?: string[] | null;
  /** Enlace de Google Maps propio del partido; null = se usa el de la cancha. */
  mapsUrl?: string | null;
  venue: Venue;
  confirmedCount: number;
  /** Inscritos (pagados) en orden de inscripcion: nombre y foto, para mostrar el grupo en las tarjetas. */
  squad?: { name: string; avatar: string | null; guest?: boolean }[];
  /** Cuantos inscritos (pagados) hay en total: `squad` trae solo las primeras fotos. */
  squadTotal?: number;
  /** Solo en /api/matches/mine: mi estado en el partido. */
  playerStatus?: "confirmed" | "waitlist";
  /** Solo en /api/matches/mine: si ya pague mi cupo (el pase solo existe despues de pagar). */
  playerPaid?: boolean;
  /** Solo en /api/matches/mine: acompañantes que inscribi. */
  playerGuests?: number;
}

export interface MatchPlayer {
  userId: string;
  name: string;
  avatar: string | null;
  status: "confirmed" | "waitlist";
  paid: boolean | null;
  /** Acompañantes que esta persona inscribio (cada uno ocupa un cupo). */
  guests: number;
  /** Nombre de cada acompañante (mismo orden); puede venir vacio o incompleto: la plantilla usa "Acompañante de ...". */
  guestNames?: string[];
  /** Cupo reservado sin pagar: limite (ISO) para pagar antes de perderlo. null = ya pagado, suplente u organizador (o comprobante en revision). */
  holdExpiresAt?: string | null;
  /** Pago manual: "pending" = comprobante enviado, espera al administrador; "rejected" = fue rechazado (hay que volver a enviarlo). */
  receiptStatus?: "pending" | "rejected" | null;
  /** Compra adicional: entradas extra (incluidos en `guests`) que aun no se pagan. */
  pendingSeats?: number;
  /** Entradas que cubre el comprobante enviado (null = todas las de la reserva). */
  receiptSeats?: number | null;
  /** Posicion de juego del perfil ("portero" = guardameta: lleva el icono de guantes). */
  position?: string | null;
}

export interface MatchDetail extends MatchSummary {
  players: MatchPlayer[];
  /** Presentacion del anfitrion (su perfil de anfitrion), si la escribio. */
  organizerBio?: string | null;
}

/** Partido del anfitrion con su desglose de entradas y lo cobrado (panel de anfitrion). */
export interface HostMatch extends MatchSummary {
  paidSeats: number;
  unpaidSeats: number;
  waitlistSeats: number;
  /** Entradas pagadas por la cuota. */
  revenue: number;
}
export interface HostStats {
  total: number; upcoming: number; live: number; played: number; cancelled: number;
  /** Jugadores distintos que se inscribieron en sus partidos. */
  players: number;
  seatsPaid: number;
  revenue: number;
  /** Ocupacion media (0-100) de sus partidos no cancelados. */
  occupancy: number;
}
export interface HostDashboard { stats: HostStats; matches: HostMatch[] }
/** Panel del anfitrion: estadisticas y sus partidos. Solo responde si el perfil de anfitrion esta activo. */
export function useHostDashboard(enabled = true) {
  return useQuery<HostDashboard>({ queryKey: ["/api/host/dashboard"], enabled, staleTime: 0 });
}
export interface HostProfile { bio: string | null; hostSince: string | null }
export function useHostProfile(enabled = true) {
  return useQuery<HostProfile>({ queryKey: ["/api/host/profile"], enabled });
}

/** Mensaje del chat del partido ("Camerino & Coordinacion"). */
export interface MatchMessage {
  id: string;
  userId: string;
  name: string;
  avatar: string | null;
  body: string;
  createdAt: string;
  /** Optimista: aun no confirmado por el servidor. */
  pending?: boolean;
  /** El servidor censuro un telefono, enlace o correo del mensaje (solo en la respuesta al enviar, chats abiertos). */
  censored?: boolean;
}

export const FORMAT_LABEL: Record<string, string> = {
  futbol_5: "Fútbol 5",
  futbol_6: "Fútbol 6",
  futbol_7: "Fútbol 7",
  futbol_8: "Fútbol 8",
  futbol_11: "Fútbol 11",
};
export const LEVEL_LABEL: Record<string, string> = {
  recreativo: "Recreativo",
  intermedio: "Intermedio",
  competitivo: "Competitivo",
};
export const GENDER_LABEL: Record<string, string> = {
  mixto: "Mixto",
  varones: "Varones",
  mujeres: "Mujeres",
};
export const SURFACE_LABEL: Record<string, string> = {
  grass_sintetico: "Grass sintético",
  grass_natural: "Grass natural",
  loza: "Loza",
  futsal: "Futsal",
};

export const FORMAT_OPTIONS = Object.entries(FORMAT_LABEL).map(([id, label]) => ({ id, label }));
export const LEVEL_OPTIONS = Object.entries(LEVEL_LABEL).map(([id, label]) => ({ id, label }));
export const GENDER_OPTIONS = Object.entries(GENDER_LABEL).map(([id, label]) => ({ id, label }));
/** Minutos que se guarda un cupo reservado sin pagar (misma fuente que el servidor). */
export { HOLD_MINUTES };

/** "Cuando" del feed (no es un campo del partido: se filtra por el dia). */
export const WHEN_OPTIONS = [{ id: "today", label: "Hoy" }, { id: "tomorrow", label: "Mañana" }];

/** Opciones de filtro que el administrador apago. Clave "<kind>:<value>" (kind: when | format | level | gender). */
export interface FilterOptionsState { disabled: { kind: string; value: string }[] }
export function useFilterOptions() {
  return useQuery<FilterOptionsState>({ queryKey: ["/api/filter-options"], staleTime: STALE_SHORT_MS });
}
export function useDisabledFilters(): Set<string> {
  const { data } = useFilterOptions();
  return useMemo(() => new Set((data?.disabled ?? []).map((d) => `${d.kind}:${d.value}`)), [data]);
}

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: LIMA_TZ });

/** "Hoy", "Mañana" o el día corto ("Sáb 28"): lo que la gente dice al convocar. Con `long`, el día completo ("Sábado 28"). */
export function dayLabel(iso: string, now = new Date(), long = false): string {
  const d = new Date(iso);
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + DAY_MS));
  const key = dayKey(d);
  if (key === today) return "Hoy";
  if (key === tomorrow) return "Mañana";
  const wd = d.toLocaleDateString("es-PE", { timeZone: LIMA_TZ, weekday: long ? "long" : "short" }).replace(".", "");
  const day = d.toLocaleDateString("es-PE", { timeZone: LIMA_TZ, day: "numeric" });
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)} ${day}`;
}

/** El partido ya termino (paso su hora de fin). */
export const hasEnded = (m: { startsAt: string; durationMinutes: number }): boolean => Date.parse(m.startsAt) + m.durationMinutes * MINUTE_MS <= Date.now();

/** El partido ya empezo (en juego o terminado): no admite inscripciones. */
export const hasStarted = (m: { startsAt: string }): boolean => Date.parse(m.startsAt) <= Date.now();

/** "8:30 PM": la hora como se dice en Lima en los avisos de partido. */
export function time12Label(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: LIMA_TZ, hour: "numeric", minute: "2-digit", hour12: true });
}

/** "8:30 PM - 9:30 PM" segun la duracion del partido. */
export function timeRange12(iso: string, durationMinutes: number): string {
  const end = new Date(new Date(iso).getTime() + durationMinutes * MINUTE_MS).toISOString();
  return `${time12Label(iso)} - ${time12Label(end)}`;
}

/** "HOY, 8:30 PM - 9:30 PM" / "MAÑANA, ..." / "SÁB 28, ...": rotulo del bloque de horario de la tarjeta. */
export function whenLabel(iso: string, durationMinutes: number): string {
  return `${dayLabel(iso).toUpperCase()}, ${timeRange12(iso, durationMinutes)}`;
}

/** Cantidad de entradas pedida en la URL del pago: `?entradas=N`. */
export function seatsFromSearch(search: string): number {
  return Number(new URLSearchParams(search).get("entradas")) || 1;
}

/** Porcentaje de cupos ocupados (0-100, redondeado hacia abajo: 13 de 14 = 92%). */
export function fillPercent(m: Pick<MatchSummary, "maxPlayers" | "confirmedCount">): number {
  if (m.maxPlayers <= 0) return 0;
  return Math.min(100, Math.floor((m.confirmedCount / m.maxPlayers) * 100));
}

export function priceLabel(price: string | number): string {
  const n = Number(price);
  return n > 0 ? `S/ ${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}` : "Gratis";
}

/** Cupos libres (nunca negativo). */
export const spotsLeft = (m: Pick<MatchSummary, "maxPlayers" | "confirmedCount">) => Math.max(0, m.maxPlayers - m.confirmedCount);

export interface MatchFilters {
  city?: string;
  district?: string;
  format?: string;
  level?: string;
  gender?: string;
  /** "1" = historial: las pichangas que ya terminaron. */
  history?: string;
}

export function matchesUrl(f: MatchFilters): string {
  const q = new URLSearchParams();
  (Object.keys(f) as (keyof MatchFilters)[]).forEach((k) => { if (f[k]) q.set(k, f[k] as string); });
  const s = q.toString();
  return s ? `/api/matches?${s}` : "/api/matches";
}

// El queryKey es la URL completa: el queryFn por defecto (lib/queryClient.ts) hace queryKey.join("/").
export function useMatches(filters: MatchFilters, enabled = true) {
  return useQuery<MatchSummary[]>({ queryKey: [matchesUrl(filters)], enabled });
}
export function useMatch(id: string | undefined) {
  return useQuery<MatchDetail>({ queryKey: [`/api/matches/${id}`], enabled: !!id });
}
export function useMyMatches(enabled = true) {
  // staleTime 0: mi inscripcion/pago define botones y pase; no servir la copia guardada (IndexedDB, 5 min) sin revalidar.
  // select: un 401 (sin sesion) llega como null y el `= []` del llamador no lo cubre.
  return useQuery<MatchSummary[], Error, MatchSummary[]>({ queryKey: ["/api/matches/mine"], enabled, staleTime: 0, select: (d) => d ?? [] });
}
export function useVenues() {
  return useQuery<Venue[], Error, Venue[]>({ queryKey: ["/api/venues"], staleTime: STALE_LONG_MS, select: (d) => d ?? [] });
}

/** Notas del partido (descripcion): solo el organizador las agrega o cambia; el admin las edita desde su panel. */
export function useUpdateMatchDescription() {
  return useMutation({
    mutationFn: async ({ id, description }: { id: string; description: string }) =>
      (await apiRequest("PATCH", `/api/matches/${id}`, { description: description.trim() || null })).json(),
  });
}

/** Anotarse / bajarse: tras cada accion se refresca el feed, el detalle y Mis partidos. */
export function useJoinLeave(matchId: string) {
  const qc = useQueryClient();
  const refresh = () => {
    invalidateMatches(qc);
  };
  const join = useMutation({
    mutationFn: async (input?: { paid?: boolean; guests?: number; guestNames?: string[]; extra?: number; requireSpots?: boolean }) =>
      (await apiRequest("POST", `/api/matches/${matchId}/join`, input ?? {})).json() as Promise<{ status: "confirmed" | "waitlist"; paid: boolean }>,
    onSuccess: refresh,
  });
  const leave = useMutation({
    mutationFn: async () => (await apiRequest("DELETE", `/api/matches/${matchId}/join`)).json(),
    onSuccess: refresh,
  });
  return { join, leave };
}

/**
 * Chat del partido. Consulta cada 15 s mientras la pantalla esta abierta: los mensajes llegan sin recargar y sin
 * WebSocket (mismo criterio que el chat de la app).
 */
export function useChatMessages(path: string | undefined, enabled = true) {
  return useQuery<MatchMessage[]>({
    queryKey: [path],
    enabled: !!path && enabled,
    refetchInterval: CHAT_POLL_MS,
    staleTime: CHAT_STALE_MS,
  });
}
/** Ultimo mensaje de un chat (vista previa en la lista de Chats). */
export interface ChatPreview { body: string; userId: string; name: string; createdAt: string }
export interface ChatPreviews { general: ChatPreview | null; matches: Record<string, ChatPreview> }
export function useChatPreviews() {
  return useQuery<ChatPreviews>({ queryKey: ["/api/chats/previews"], refetchInterval: CHAT_POLL_MS, staleTime: CHAT_STALE_MS });
}
export const useMatchMessages = (matchId: string | undefined, enabled = true) =>
  useChatMessages(matchId ? `/api/matches/${matchId}/messages` : undefined, enabled);

/** Enviar al chat con UI optimista: el mensaje aparece al instante y se confirma al volver el servidor. */
export function useSendChatMessage(
  path: string,
  me: { id: string; name: string; avatar?: string | null },
) {
  const qc = useQueryClient();
  const key = [path];
  return useMutation({
    mutationFn: async (body: string) =>
      (await apiRequest("POST", path, { body })).json() as Promise<MatchMessage>,
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<MatchMessage[]>(key);
      const temp: MatchMessage = {
        id: `temp-${Date.now()}`,
        userId: me.id,
        name: me.name,
        avatar: me.avatar ?? null,
        body,
        createdAt: new Date().toISOString(),
        pending: true,
      };
      qc.setQueryData<MatchMessage[]>(key, (old = []) => [...old, temp]);
      return { prev };
    },
    onError: (_error, _body, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (message) => {
      qc.setQueryData<MatchMessage[]>(key, (old = []) => [
        ...(old ?? []).filter((m) => !m.id.startsWith("temp-")),
        message,
      ]);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: ["/api/chats/previews"] });
    },
  });
}

export const useSendMatchMessage = (matchId: string, me: { id: string; name: string; avatar?: string | null }) =>
  useSendChatMessage(`/api/matches/${matchId}/messages`, me);

/** Portada por defecto: ninguna pichanga queda sin portada (cancha sin foto o foto que no carga). */
export const DEFAULT_COVER = "/venues/portada-default.jpg";
/** Fotos que se muestran del partido: sus portadas o, si no tiene, las de la cancha. */
export const coverPhotos = (m: { photos?: string[] | null; venue: { photos?: string[] | null } }): string[] =>
  (m.photos?.length ? m.photos : m.venue.photos) ?? [];
export const coverOf = (venue: { photos?: string[] | null }): string => venue.photos?.find(Boolean) || DEFAULT_COVER;

export const DEFAULT_CITY = "Lima";
const CITY_KEY = "pichangas:city";

/** Ciudad elegida la ultima vez (por dispositivo). El almacenamiento puede fallar (modo privado): cae a Lima. */
export function loadCity(): string {
  try { return localStorage.getItem(CITY_KEY) || DEFAULT_CITY; } catch { return DEFAULT_CITY; }
}
export function saveCity(city: string): void {
  try { localStorage.setItem(CITY_KEY, city); } catch { /* sin almacenamiento: no se recuerda */ }
}

/** Ciudades que tienen canchas, con Lima primero y el resto en orden alfabetico. */
export function citiesOf(venues: Venue[]): string[] {
  const set = new Set(venues.map((v) => v.city));
  return Array.from(set).sort((a, b) => (a === DEFAULT_CITY ? -1 : b === DEFAULT_CITY ? 1 : a.localeCompare(b, "es")));
}

/** Centro de las ciudades donde opera la app: sirve cuando sus canchas aun no tienen coordenadas. */
const CITY_CENTERS: Record<string, [number, number]> = {
  Cusco: [-13.5320, -71.9675], Lima: [-12.0464, -77.0428], Arequipa: [-16.4090, -71.5375], Trujillo: [-8.1116, -79.0288],
  Chiclayo: [-6.7714, -79.8409], Piura: [-5.1945, -80.6328], Huancayo: [-12.0651, -75.2049], Puno: [-15.8402, -70.0219],
};

/** Ciudad con canchas mas cercana a unas coordenadas (promedio de las coordenadas de sus canchas). null si ninguna tiene coordenadas. */
export function nearestCity(venues: Venue[], lat: number, lng: number): string | null {
  const acc = new Map<string, { la: number; ln: number; n: number }>();
  for (const v of venues) {
    const la = Number(v.latitude), ln = Number(v.longitude);
    if (v.latitude == null || v.longitude == null || !Number.isFinite(la) || !Number.isFinite(ln)) continue;
    const c = acc.get(v.city) ?? { la: 0, ln: 0, n: 0 };
    acc.set(v.city, { la: c.la + la, ln: c.ln + ln, n: c.n + 1 });
  }
  let best: string | null = null;
  let bestD = Infinity;
  acc.forEach((c, city) => {
    const dLa = c.la / c.n - lat;
    const dLn = (c.ln / c.n - lng) * Math.cos((lat * Math.PI) / 180);
    const d = dLa * dLa + dLn * dLn;
    if (d < bestD) { bestD = d; best = city; }
  });
  return best;
}

export type MatchSort = "time" | "price" | "spots";
export const SORT_OPTIONS: readonly { id: MatchSort; label: string }[] = [
  { id: "time", label: "Más próximas" },
  { id: "price", label: "Más baratas" },
  { id: "spots", label: "Más entradas disponibles" },
];

// ───────────── Pase digital del partido ─────────────

/** Numero de pase estable por jugador y partido ("#4829"): el mismo en cada visita, sin guardarlo en la base. */
export function passNumber(matchId: string, userId: string): string {
  let hash = 0;
  for (const ch of `${matchId}:${userId}`) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return String(1000 + (hash % 9000));
}

export { seatNumber } from "@/lib/squad";

export interface MatchTeam {
  id: "verde" | "blanco";
  label: string;
  /** Punto de color del equipo (verde electrico / blanco). */
  dotClass: string;
}

/**
 * Equipos referenciales: se reparten alternando el orden de anotacion (1 Verde, 2 Blanco...). No hay tabla de equipos:
 * en la cancha los capitanes pueden cambiarlos. Se muestra para que el jugador sepa que chaleco le toca.
 */
export function teamOf(match: MatchDetail, userId: string): MatchTeam | null {
  const seat = seatNumber(match, userId);
  if (seat === 0) return null;
  return seat % 2 === 1
    ? { id: "verde", label: "Chaleco Verde", dotClass: "bg-pitch" }
    : { id: "blanco", label: "Chaleco Blanco", dotClass: "bg-night-text" };
}

const gcalDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** "Agregar al calendario": plantilla de Google Calendar (funciona en telefono y escritorio). */
export function googleCalendarUrl(match: MatchSummary): string {
  const start = new Date(match.startsAt);
  const end = new Date(start.getTime() + match.durationMinutes * MINUTE_MS);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: match.title,
    dates: `${gcalDate(start)}/${gcalDate(end)}`,
    details: `Pichanga ${FORMAT_LABEL[match.format] ?? match.format} · ${LEVEL_LABEL[match.level] ?? match.level}. Organiza ${match.organizerName}.`,
    location: [match.venue.name, venueAddressText(match.venue), match.venue.district, match.venue.city].filter(Boolean).join(", "),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const LINK_RE = /https?:\/\/\S+/i;

/** Enlace de mapas pegado en la direccion (el admin a veces pone ahi el enlace de Google Maps); null si no hay. */
export function venueAddressLink(venue: Pick<Venue, "address">): string | null {
  return venue.address?.match(LINK_RE)?.[0] ?? null;
}

/** Direccion para mostrar: sin el enlace de mapas (ese va en "Cómo llegar"). */
export function venueAddressText(venue: Pick<Venue, "address">): string {
  return (venue.address ?? "").replace(LINK_RE, "").replace(/\s{2,}/g, " ").trim().replace(/^[,\s]+|[,\s]+$/g, "");
}

/** Link de mapas con la cancha: el enlace pegado en la direccion si lo hay; si no, coordenadas; si no, nombre + direccion + distrito. */
export function mapsUrl(venue: Venue): string {
  const pasted = venueAddressLink(venue);
  if (pasted) return pasted;
  const query = venue.latitude && venue.longitude
    ? `${venue.latitude},${venue.longitude}`
    : [venue.name, venueAddressText(venue), venue.district, venue.city].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Texto para invitar a un pata (Web Share / copiar). Incluye el enlace al partido si hay navegador. */
export function inviteMessage(match: MatchSummary): string {
  const left = spotsLeft(match);
  const link = typeof window !== "undefined" ? `${window.location.origin}${PLAY_ROUTES.match(match)}` : "";
  const cupos = left === 0 ? "ya esta completo, entra de suplente" : left === 1 ? "queda 1 entrada" : `quedan ${left} entradas`;
  return `Inscríbete conmigo a "${match.title}" · ${whenLabel(match.startsAt, match.durationMinutes)} en ${match.venue.name}, ${match.venue.district}. ${cupos}.${link ? `\n${link}` : ""}`;
}

/** Regla del encuentro tal como la configura el admin (GET /api/pichanga-rules). */
export interface PichangaRule {
  id: string;
  title: string;
  description: string;
  icon: string;
}
export const usePichangaRules = () => useQuery<PichangaRule[]>({ queryKey: ["/api/pichanga-rules"], staleTime: STALE_SHORT_MS });
/** Texto de la regla para un partido: `{hora}` se reemplaza por la hora del pitazo. */
export const ruleText = (rule: PichangaRule, startsAt: string) => rule.description.split("{hora}").join(time12Label(startsAt));

/** Busqueda por texto (titulo, cancha, distrito, formato) y orden, sobre lo que ya trajo el servidor. */
export function searchAndSort(list: MatchSummary[], query: string, sort: MatchSort): MatchSummary[] {
  const q = query.trim().toLowerCase();
  const out = q
    ? list.filter((m) =>
        [m.title, m.venue.name, m.venue.district, FORMAT_LABEL[m.format], LEVEL_LABEL[m.level]].some((t) => (t ?? "").toLowerCase().includes(q)),
      )
    : [...list];
  if (sort === "price") out.sort((a, b) => Number(a.pricePerPlayer) - Number(b.pricePerPlayer));
  if (sort === "spots") out.sort((a, b) => spotsLeft(b) - spotsLeft(a));
  if (sort === "time") out.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  return out;
}

// ───────────── Pago manual (comprobante) ─────────────

export interface PaymentAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  accountType: string;
}

/** Cuentas donde el jugador transfiere (las carga el administrador). */
export const usePaymentAccounts = () => useQuery<PaymentAccount[]>({ queryKey: ["/api/pichangas/payment-accounts"], staleTime: STALE_DEFAULT_MS });

/** Envia la captura de la transferencia: el cupo reservado queda "en verificacion" hasta que el administrador la apruebe. */
export function useSendReceipt(matchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("receipt", await prepareImage(file));
      return (await apiRequest("POST", `/api/matches/${matchId}/receipt`, form)).json() as Promise<{ receiptStatus: "pending" }>;
    },
    onSuccess: () => { invalidateMatches(qc); },
  });
}

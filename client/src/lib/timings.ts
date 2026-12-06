// Tiempos que comparten varias pantallas. Un tiempo de un solo uso se queda como constante en su modulo.
import { DAY_MS, MINUTE_MS, SECOND_MS } from "@shared/time";

/** Cuanto se considera fresca una respuesta antes de volver a pedirla. */
export const STALE_SHORT_MS = MINUTE_MS;
export const STALE_DEFAULT_MS = 5 * MINUTE_MS;
export const STALE_LONG_MS = 10 * MINUTE_MS;

/** Cache persistida (IndexedDB): `gcTime` de React Query y `maxAge` del persistidor deben ser iguales. */
export const CACHE_RETENTION_MS = 7 * DAY_MS;

/** Chat: cada cuanto se consulta y cuanto vale la ultima respuesta. */
export const CHAT_POLL_MS = 15 * SECOND_MS;
export const CHAT_STALE_MS = 5 * SECOND_MS;
/** Sondeo lento: comprobantes del admin y chat mientras se impersona. */
export const SLOW_POLL_MS = 30 * SECOND_MS;

/** Pantallas de acceso: pausa para leer el aviso antes de redirigir. */
export const AUTH_ERROR_REDIRECT_MS = 3 * SECOND_MS;
export const AUTH_SUCCESS_REDIRECT_MS = 2.5 * SECOND_MS;
/** Tope de espera a que Supabase termine de intercambiar el codigo. */
export const AUTH_SESSION_WAIT_MS = 12 * SECOND_MS;

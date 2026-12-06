// Deteccion del entorno de ejecucion.
// Desarrollo solo si se declara explicitamente: un host sin NODE_ENV se trata como produccion.
export const IS_DEV = process.env.NODE_ENV === "development";
export const IS_VERCEL = Boolean(process.env.VERCEL);
/** Cuanto vale un usuario o una sesion ya validados antes de volver a la base (session-store.ts, auth-user.ts). */
export const AUTH_CACHE_MS = 15_000;
/** Cierre de clientes ociosos de los dos pools (datos y sesiones). En Vercel, rapido para no multiplicar conexiones. */
export const DB_IDLE_TIMEOUT_MS = IS_VERCEL ? 10_000 : 60_000;
export const SESSION_COOKIE = "pichanguito.session";
// En Vercel cada arranque en frio ejecutaria las migraciones; solo se corren si RUN_MIGRATIONS=1
// (la base ya esta migrada). Fuera de Vercel siempre corren, como antes.
export const RUN_MIGRATIONS = !IS_VERCEL || process.env.RUN_MIGRATIONS === "1";

import { MINUTE_MS } from "@shared/time";
import { isAccountActive } from "@shared/status";
import { DEFAULT_COUNTRY } from "@shared/site";
import { IMAGE_MIME_TYPES, UPLOAD_MAX_BYTES, UPLOAD_MAX_MB, BIO_MAX, GUESTS_MAX, GUEST_NAME_MAX, MATCH_DESCRIPTION_MAX, SEATS_PER_PERSON_MAX } from "@shared/limits";
import type { Express, Request, Response } from "express";
import { and, asc, desc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import multer from "multer";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { ObjectStorageService } from "./object_storage";
import { venueDistrictCodes } from "@shared/peru-geo";
import { IS_VERCEL, RUN_MIGRATIONS } from "./runtime";
import { storage } from "./storage";
import { getAuthUser } from "./auth-user";
import { compileFilterRule, maskContact, scanContact, type FilterRule } from "@shared/contact-filter";
import {
  venues, matches, matchPlayers, matchMessages, openMessages, users, playerProfiles, bankAccounts,
  PLAYER_POSITIONS, PLAYER_AGE_MIN, PLAYER_AGE_MAX, playerProfileFields,
  insertVenueSchema, insertMatchSchema,
  MATCH_FORMATS, MATCH_LEVELS, MATCH_GENDERS,
} from "@shared/schema";
import { HOLD_MINUTES, MESSAGE_MAX } from "@shared/limits";

function currentUserId(req: Request): string | null {
  return getAuthUser(req)?.id ?? null;
}

function requireUser(req: Request, res: Response): string | null {
  const id = currentUserId(req);
  if (!id) res.status(401).json({ message: "Inicia sesión para continuar" });
  return id;
}

/** Las cuentas suspendidas no reservan cupos ni crean partidos. */
async function isSuspended(userId: string): Promise<boolean> {
  const [u] = await db.select({ status: users.status }).from(users).where(eq(users.id, userId));
  return !isAccountActive(u?.status);
}

/** Jugadores confirmados por partido (para cupos). */
async function confirmedCounts(matchIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (matchIds.length === 0) return map;
  const rows = await db
    .select({ matchId: matchPlayers.matchId, n: sql<number>`coalesce(sum(1 + ${matchPlayers.guests}), 0)::int` })
    .from(matchPlayers)
    // El organizador no ocupa cupo: su fila (da acceso al chat) no cuenta.
    .where(and(inArray(matchPlayers.matchId, matchIds), eq(matchPlayers.status, "confirmed"), sql`${matchPlayers.userId} <> (select ${matches.organizerId} from ${matches} where ${matches.id} = ${matchPlayers.matchId})`))
    .groupBy(matchPlayers.matchId);
  for (const r of rows) map.set(r.matchId, r.n);
  return map;
}

/** Solo el organizador y quienes tienen cupo (confirmado y pagado) ven y escriben en el chat del partido. No entran suplentes ni reservas sin pagar. */
async function isMatchMember(matchId: string, userId: string): Promise<boolean> {
  const [match] = await db.select({ organizerId: matches.organizerId }).from(matches).where(eq(matches.id, matchId));
  if (!match) return false;
  if (match.organizerId === userId) return true;
  const [player] = await db
    .select({ id: matchPlayers.id })
    .from(matchPlayers)
    .where(and(eq(matchPlayers.matchId, matchId), eq(matchPlayers.userId, userId), eq(matchPlayers.status, "confirmed"), eq(matchPlayers.paid, true)));
  return Boolean(player);
}

/** Agrega la columna de acompañantes si falta (mismo criterio que las demas migraciones de arranque). */
async function ensureReceiptColumns() {
  try {
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_url text`);
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_status text`);
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_at timestamp`);
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS pending_seats integer NOT NULL DEFAULT 0`);
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_seats integer`);
  } catch (error) {
    console.error("[Pichangas] no se pudieron crear las columnas del comprobante:", error);
  }
}

async function ensureGuestsColumn() {
  try {
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS guests integer NOT NULL DEFAULT 0`);
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS guest_names text[] NOT NULL DEFAULT '{}'`);
  } catch (error) {
    console.error("[Pichangas] no se pudo agregar match_players.guests:", error);
  }
}

/** Tabla de los chats abiertos (general y preguntas por partido). Aditiva e idempotente, como las demas migraciones de arranque. */
async function ensureOpenMessagesTable() {
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS open_messages (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      match_id varchar REFERENCES matches(id) ON DELETE CASCADE,
      user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body text NOT NULL,
      created_at timestamp DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS open_messages_match_created_idx ON open_messages (match_id, created_at)`);
  } catch (error) {
    console.error("[Pichangas] no se pudo crear open_messages:", error);
  }
}

// Antispam de los chats abiertos: un mensaje cada 1,5 s por usuario (en memoria; vale por instancia).
const OPEN_CHAT_GAP_MS = 1500;
const lastOpenPost = new Map<string, number>();

/** Limite de ritmo de los chats (uno por usuario, compartido entre el chat del equipo y los abiertos). Se anota ANTES de cualquier await para que peticiones en paralelo no se lo salten. */
function chatPostedTooFast(userId: string): boolean {
  const now = Date.now();
  if (now - (lastOpenPost.get(userId) ?? 0) < OPEN_CHAT_GAP_MS) return true;
  lastOpenPost.set(userId, now);
  if (lastOpenPost.size > 5000) for (const [id, t] of lastOpenPost) if (now - t > OPEN_CHAT_GAP_MS) lastOpenPost.delete(id);
  return false;
}

/**
 * Chats abiertos (general y preguntas): entre desconocidos, asi que un telefono, enlace o correo se censura antes de guardar
 * (mismo motor que el chat de pedidos). El chat del equipo NO se filtra: son personas con entrada pagada que coordinan la llegada.
 * Si el filtro falla, el mensaje pasa (no se bloquea el chat) y el fallo queda en el log.
 */
let chatFilterCache: { blacklist: FilterRule[]; whitelist: FilterRule[]; loadedAt: number } | null = null;
/** El admin edito las reglas del filtro: la proxima vez se vuelven a leer de la base. */
export function invalidateChatFilterRules() { chatFilterCache = null; }
async function censorOpenChatText(body: string): Promise<{ text: string; censored: boolean }> {
  try {
    const now = Date.now();
    if (!chatFilterCache || now - chatFilterCache.loadedAt > 5 * MINUTE_MS) {
      const rules = await storage.getFilterRules();
      chatFilterCache = {
        blacklist: rules.filter((r) => r.type === "blacklist").map((r) => compileFilterRule(r.value)),
        whitelist: rules.filter((r) => r.type === "whitelist").map((r) => compileFilterRule(r.value)),
        loadedAt: now,
      };
    }
    if (scanContact(body, chatFilterCache).severity !== "high") return { text: body, censored: false };
    const text = maskContact(body, chatFilterCache);
    return { text, censored: text !== body };
  } catch (error) {
    console.error("[CONTACT_FILTER] chat abierto: se entrega sin filtrar:", error);
    return { text: body, censored: false };
  }
}

/**
 * Chat abierto en `path`: cualquier jugador con sesion lo lee y escribe. `resolve` devuelve el partido al que pertenece
 * (null = chat general; undefined = no existe). Moderacion minima: limite de ritmo, 500 caracteres y las cuentas suspendidas no escriben.
 */
function registerOpenChat(app: Express, path: string, resolve: (req: Request) => Promise<string | null | undefined>) {
  app.get(path, async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const matchId = await resolve(req);
      if (matchId === undefined) return res.status(404).json({ message: "Partido no encontrado" });
      const rows = await db
        .select({ id: openMessages.id, userId: openMessages.userId, body: openMessages.body, createdAt: openMessages.createdAt, name: users.name, avatar: users.avatar })
        .from(openMessages)
        .innerJoin(users, eq(openMessages.userId, users.id))
        .where(matchId === null ? isNull(openMessages.matchId) : eq(openMessages.matchId, matchId))
        .orderBy(sql`${openMessages.createdAt} desc`)
        .limit(100);
      res.json(rows.reverse());
    } catch (error) {
      console.error(`[GET ${path}] error:`, error);
      res.status(500).json({ message: "No se pudo cargar el chat" });
    }
  });

  app.post(path, async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const parsed = z.object({ body: z.string().trim().min(1).max(MESSAGE_MAX) }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Escribe un mensaje de hasta 500 caracteres" });
      if (chatPostedTooFast(userId)) return res.status(429).json({ message: "Espera un momento antes de enviar otro mensaje" });

      const matchId = await resolve(req);
      if (matchId === undefined) return res.status(404).json({ message: "Partido no encontrado" });
      const [user] = await db.select({ name: users.name, avatar: users.avatar, status: users.status }).from(users).where(eq(users.id, userId));
      if (!isAccountActive(user?.status)) return res.status(403).json({ message: "Tu cuenta no puede escribir en el chat" });

      const { text, censored } = await censorOpenChatText(parsed.data.body);
      const [message] = await db.insert(openMessages).values({ matchId, userId, body: text }).returning();
      res.status(201).json({ ...message, name: user?.name ?? "", avatar: user?.avatar ?? null, censored });
    } catch (error) {
      console.error(`[POST ${path}] error:`, error);
      res.status(500).json({ message: "No se pudo enviar el mensaje" });
    }
  });
}

/** Crea la tabla del perfil de jugador si falta (aditivo e idempotente, como las demas migraciones de arranque). */
async function ensurePlayerProfilesTable() {
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS player_profiles (
      user_id varchar PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      age integer,
      position text,
      updated_at timestamp DEFAULT now()
    )`);
    await db.execute(sql`ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS is_host boolean NOT NULL DEFAULT false`);
    await db.execute(sql`ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS birth_date date`);
    for (const col of ["alias", "gender", "region", "province", "district", "bio"]) await db.execute(sql.raw(`ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS ${col} text`));
    await db.execute(sql`ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS host_bio text`);
    await db.execute(sql`ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS host_since timestamp`);
    await db.execute(sql`UPDATE player_profiles SET host_since = coalesce(updated_at, now()) WHERE is_host = true AND host_since IS NULL`);
  } catch (error) {
    console.error("[Pichangas] no se pudo crear player_profiles:", error);
  }
}

/** Portadas por partido (aditivo e idempotente). */
async function ensureMatchPhotosColumn() {
  try {
    await db.execute(sql`ALTER TABLE matches ADD COLUMN IF NOT EXISTS photos text[] NOT NULL DEFAULT '{}'::text[]`);
  } catch (error) {
    console.error("[Pichangas] no se pudo agregar matches.photos:", error);
  }
}

/** Enlace de Google Maps por partido (aditivo e idempotente). */
async function ensureMatchMapsUrlColumn() {
  try {
    await db.execute(sql`ALTER TABLE matches ADD COLUMN IF NOT EXISTS maps_url text`);
  } catch (error) {
    console.error("[Pichangas] no se pudo agregar matches.maps_url:", error);
  }
}

/** Contador de vistas por partido (aditivo e idempotente). */
async function ensureMatchViewCountColumn() {
  try {
    await db.execute(sql`ALTER TABLE matches ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0`);
  } catch (error) {
    console.error("[Pichangas] no se pudo agregar matches.view_count:", error);
  }
}

/** id corto (8 caracteres) -> id completo. Los ids no cambian: se recuerdan para no consultar la base en cada /api/matches/<id8>/... */
const shortIds = new Map<string, string>();
const rememberMatchIds = (rows: { id: string }[]) => { for (const r of rows) shortIds.set(r.id.slice(0, 8), r.id); };

/** Minutos que se reserva un cupo sin pagar: pasado el plazo se libera y entra el siguiente de la lista de espera. */
export { HOLD_MINUTES };
const HOLD_MS = HOLD_MINUTES * MINUTE_MS;

async function ensureConfirmedAtColumn() {
  try {
    await db.execute(sql`ALTER TABLE match_players ADD COLUMN IF NOT EXISTS confirmed_at timestamp`);
  } catch (error) {
    console.error("[Pichangas] no se pudo agregar match_players.confirmed_at:", error);
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Asciende suplentes en orden mientras sus cupos (1 + acompañantes) quepan; cada uno empieza su reserva de pago. */
export async function promoteWaitlist(tx: Tx, match: typeof matches.$inferSelect) {
  const [{ n }] = await tx
    .select({ n: sql<number>`coalesce(sum(1 + ${matchPlayers.guests}), 0)::int` })
    .from(matchPlayers)
    .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.status, "confirmed"), ne(matchPlayers.userId, match.organizerId)));
  let taken = n;
  const waiting = await tx
    .select()
    .from(matchPlayers)
    .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.status, "waitlist")))
    .orderBy(asc(matchPlayers.joinedAt));
  for (const w of waiting) {
    if (taken + 1 + w.guests > match.maxPlayers) continue;
    await tx.update(matchPlayers).set({ status: "confirmed", confirmedAt: new Date() }).where(eq(matchPlayers.id, w.id));
    taken += 1 + w.guests;
  }
  await tx.update(matches).set({ status: taken >= match.maxPlayers ? "full" : "open" }).where(eq(matches.id, match.id));
}

let releasing = false;
/** Libera los cupos reservados que no se pagaron en HOLD_MINUTES y asciende a la lista de espera. Se llama en cada lectura y cada minuto. */
let lastRelease = 0;
/**
 * Libera reservas vencidas a lo mas cada 10 s. Las LECTURAS (lista y detalle) no deben pagar dos escrituras a la base en cada
 * peticion: en servidor propio corre ademas el temporizador de 60 s y la lectura no espera; en Vercel (sin temporizador) si espera.
 * Unirse y pagar siguen usando releaseExpiredHolds() directo (cupos exactos).
 */
function releaseExpiredHoldsThrottled(): Promise<void> {
  if (Date.now() - lastRelease < 10_000) return Promise.resolve();
  lastRelease = Date.now();
  const job = releaseExpiredHolds().catch((error) => { console.error("[holds] error al liberar reservas:", error); });
  return IS_VERCEL ? job : Promise.resolve();
}

export async function releaseExpiredHolds() {
  if (releasing) return;
  releasing = true;
  try {
    const freed = await db
      .delete(matchPlayers)
      .where(and(
        eq(matchPlayers.status, "confirmed"),
        sql`${matchPlayers.paid} IS NOT TRUE`,
        // Con un comprobante en revision el cupo espera al administrador: no vence.
        sql`${matchPlayers.receiptStatus} IS DISTINCT FROM 'pending'`,
        // Una reserva sin pagar siempre vence: sin confirmed_at (filas viejas o de prueba) corre desde que se anoto.
        sql`coalesce(${matchPlayers.confirmedAt}, ${matchPlayers.joinedAt}) < now() - (${HOLD_MINUTES} * interval '1 minute')`,
        sql`${matchPlayers.userId} <> (select ${matches.organizerId} from ${matches} where ${matches.id} = ${matchPlayers.matchId})`,
      ))
      .returning({ matchId: matchPlayers.matchId });
    // Compras adicionales sin pagar a tiempo: se liberan SOLO los entradas extra; los ya pagados siguen intactos.
    const freedExtra = await db
      .update(matchPlayers)
      .set({ guests: sql`${matchPlayers.guests} - ${matchPlayers.pendingSeats}`, pendingSeats: 0, receiptUrl: null, receiptStatus: null })
      .where(and(
        eq(matchPlayers.status, "confirmed"),
        eq(matchPlayers.paid, true),
        sql`${matchPlayers.pendingSeats} > 0`,
        sql`${matchPlayers.receiptStatus} IS DISTINCT FROM 'pending'`,
        sql`coalesce(${matchPlayers.confirmedAt}, ${matchPlayers.joinedAt}) < now() - (${HOLD_MINUTES} * interval '1 minute')`,
      ))
      .returning({ matchId: matchPlayers.matchId });
    for (const matchId of new Set([...freed, ...freedExtra].map((f) => f.matchId))) {
      await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
        // Ya empezado no admite inscripciones: se libera el lugar pero no se asciende a nadie de la lista de espera.
        if (match && match.status !== "cancelled" && match.status !== "finished" && match.startsAt.getTime() > Date.now()) await promoteWaitlist(tx, match);
      });
    }
  } catch (error) {
    console.error("[Pichangas] no se pudieron liberar las reservas vencidas:", error);
  } finally {
    releasing = false;
  }
}

/**
 * Zonas activadas por el administrador (panel Geografia). Sin ninguna activada no se filtra nada (la app sigue abierta a todo el Peru);
 * con alguna, el feed solo muestra partidos de canchas cuyo distrito esta activo.
 */
let geoCache: { at: number; value: Set<string> | null } | null = null;
async function activeGeoDistricts(): Promise<Set<string> | null> {
  if (geoCache && Date.now() - geoCache.at < 30_000) return geoCache.value;
  const value = await loadActiveGeoDistricts();
  geoCache = { at: Date.now(), value };
  return value;
}
async function loadActiveGeoDistricts(): Promise<Set<string> | null> {
  try {
    const result = await db.execute(sql`select code from geo_active_districts`);
    const rows = ((result as unknown as { rows?: { code: string }[] }).rows ?? (result as unknown as { code: string }[])) as { code: string }[];
    return rows.length > 0 ? new Set(rows.map((r) => r.code)) : null;
  } catch {
    return null; // la tabla aun no existe: sin filtro
  }
}

/** La cancha esta en una zona activa (o no hay zonas activadas: todo el Peru esta abierto). */
const inActiveGeo = (activeGeo: Set<string> | null, v: { district: string; city: string }) =>
  !activeGeo || venueDistrictCodes(v.district, v.city).some((c) => activeGeo.has(c));

export function registerPichangas(app: Express) {
  if (RUN_MIGRATIONS) {
    void ensureReceiptColumns();
    void ensureGuestsColumn();
    void ensureConfirmedAtColumn();
    void ensurePlayerProfilesTable();
    void ensureMatchPhotosColumn();
    void ensureMatchMapsUrlColumn();
    void ensureMatchViewCountColumn();
    void ensureOpenMessagesTable();
  }
  // Las reservas vencidas tambien se liberan solas, sin esperar a que alguien abra la pantalla.
  // En Vercel no hay proceso vivo: releaseExpiredHolds ya se llama al leer partidos.
  if (!IS_VERCEL) setInterval(() => void releaseExpiredHolds(), 60_000).unref();

  // Perfil de jugador: edad y posicion (ambos opcionales). El nombre se edita con PUT /api/user/current.
  app.get("/api/player/profile", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [row] = await db.select({ birthDate: playerProfiles.birthDate, position: playerProfiles.position, isHost: playerProfiles.isHost, alias: playerProfiles.alias, gender: playerProfiles.gender, region: playerProfiles.region, province: playerProfiles.province, district: playerProfiles.district, bio: playerProfiles.bio }).from(playerProfiles).where(eq(playerProfiles.userId, userId));
      res.json({ birthDate: row?.birthDate ?? null, position: row?.position ?? null, isHost: row?.isHost ?? false, alias: row?.alias ?? null, gender: row?.gender ?? null, region: row?.region ?? null, province: row?.province ?? null, district: row?.district ?? null, bio: row?.bio ?? null });
    } catch (error) {
      console.error("[GET /api/player/profile] error:", error);
      res.status(500).json({ message: "No se pudo cargar tu perfil" });
    }
  });

  app.put("/api/player/profile", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const parsed = z.object({
        ...playerProfileFields,
        position: z.enum(PLAYER_POSITIONS).nullable(),
      }).safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Datos inválidos" });
      // isHost NO se acepta aqui: solo el administrador asigna el rol de host (un jugador no puede promoverse).
      const d = parsed.data;
      const text = (v: string | null | undefined) => (v ? v : null); // vacio = sin dato
      const values = {
        ...(d.birthDate !== undefined && { birthDate: d.birthDate }), position: d.position,
        ...(d.alias !== undefined && { alias: text(d.alias) }), ...(d.gender !== undefined && { gender: d.gender }),
        ...(d.region !== undefined && { region: text(d.region) }), ...(d.province !== undefined && { province: text(d.province) }),
        ...(d.district !== undefined && { district: text(d.district) }), ...(d.bio !== undefined && { bio: text(d.bio) }),
        updatedAt: new Date(),
      };
      const [saved] = await db.insert(playerProfiles).values({ userId, ...values }).onConflictDoUpdate({ target: playerProfiles.userId, set: values }).returning({ isHost: playerProfiles.isHost });
      res.json({ ...values, birthDate: values.birthDate ?? null, isHost: saved?.isHost ?? false });
    } catch (error) {
      console.error("[PUT /api/player/profile] error:", error);
      res.status(500).json({ message: "No se pudo guardar tu perfil" });
    }
  });

  // URLs legibles: el cliente llama /api/matches/<id8>/... con los primeros 8 caracteres del id. Se reescribe a el id completo antes de enrutar.
  app.use("/api/matches", async (req, res, next) => {
    try {
      const m = /^\/([0-9a-f]{8})(?=[/?]|$)/.exec(req.url);
      if (m) {
        let full = shortIds.get(m[1]);
        if (!full) {
          const [row] = await db.select({ id: matches.id }).from(matches).where(sql`${matches.id} LIKE ${m[1] + "%"}`).limit(1);
          if (row) { full = row.id; shortIds.set(m[1], full); }
        }
        if (full) req.url = req.url.replace(m[1], full);
      }
    } catch (error) {
      // Antes se seguia con el id corto y la ruta respondia "Partido no encontrado" (404) tras esperar los timeouts: un error enganoso.
      console.error("[/api/matches] no se pudo resolver el id corto:", error);
      return res.status(503).json({ message: "No pudimos conectar con la base de datos. Inténtalo de nuevo en unos segundos." });
    }
    next();
  });
  // ── Canchas ──
  app.get("/api/venues", async (req, res) => {
    try {
      const district = typeof req.query.district === "string" ? req.query.district.trim() : "";
      const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
      const conds = [eq(venues.isActive, true)];
      if (district) conds.push(eq(venues.district, district));
      if (city) conds.push(eq(venues.city, city));
      const rows = await db
        .select()
        .from(venues)
        .where(and(...conds))
        .orderBy(asc(venues.city), asc(venues.district), asc(venues.name));
      // Los jugadores y hosts solo ven canchas de las zonas que el administrador activo.
      const activeGeo = await activeGeoDistricts();
      res.json(rows.filter((v) => inActiveGeo(activeGeo, v)));
    } catch (error) {
      console.error("[GET /api/venues] error:", error);
      res.status(500).json({ message: "No se pudieron cargar las canchas" });
    }
  });

  app.post("/api/venues", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const parsed = insertVenueSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
      const [venue] = await db.insert(venues).values({ ...parsed.data, createdBy: userId }).returning();
      res.status(201).json(venue);
    } catch (error) {
      console.error("[POST /api/venues] error:", error);
      res.status(500).json({ message: "No se pudo crear la cancha" });
    }
  });

  // ── Partidos ──
  app.get("/api/matches", async (req, res) => {
    try {
      await releaseExpiredHoldsThrottled();
      const q = req.query;
      // "full" se lista igual: se puede entrar como suplente.
      // El feed solo trae los que aun no empezaron: uno en juego ya no admite inscripciones, asi que no se ofrece (quien esta inscrito lo ve en Mis entradas).
      // Historial (?history=1): las que ya empezaron (en juego o terminadas), sin las canceladas, la mas reciente primero.
      const history = q.history === "1";
      const conds = history
        ? [ne(matches.status, "cancelled"), sql`${matches.startsAt} <= now()`]
        : [inArray(matches.status, ["open", "full"]), sql`${matches.startsAt} > now()`];
      if (typeof q.format === "string" && (MATCH_FORMATS as readonly string[]).includes(q.format)) conds.push(eq(matches.format, q.format));
      if (typeof q.level === "string" && (MATCH_LEVELS as readonly string[]).includes(q.level)) conds.push(eq(matches.level, q.level));
      if (typeof q.gender === "string" && (MATCH_GENDERS as readonly string[]).includes(q.gender)) conds.push(eq(matches.gender, q.gender));
      if (typeof q.district === "string" && q.district.trim()) conds.push(eq(venues.district, q.district.trim()));
      if (typeof q.city === "string" && q.city.trim()) conds.push(eq(venues.city, q.city.trim()));

      // La lista y las zonas activas no dependen una de otra: van juntas (menos viajes a la base).
      const [rows, activeGeo] = await Promise.all([
        db
          .select({ match: matches, venue: venues, organizerName: users.name, organizerAvatar: users.avatar })
          .from(matches)
          .innerJoin(venues, eq(matches.venueId, venues.id))
          .innerJoin(users, eq(matches.organizerId, users.id))
          .where(and(...conds))
          .orderBy(history ? desc(matches.startsAt) : asc(matches.startsAt))
          .limit(100),
        activeGeoDistricts(),
      ]);
      const visible = rows.filter((r) => inActiveGeo(activeGeo, r.venue));
      rememberMatchIds(visible.map((r) => r.match));
      // Inscritos (pagados) de cada partido, en orden de inscripcion: la tarjeta muestra sus fotos junto al contador.
      const ids = visible.map((r) => r.match.id);
      // Los conteos y los inscritos tampoco dependen entre si: los conteos salen mientras se consultan los inscritos.
      const countsPromise = confirmedCounts(ids);
      countsPromise.catch(() => undefined);
      // Solo viajan las primeras 5 fotos por partido (el resto va como "+N"): la lista no carga todos los inscritos.
      const SQUAD_PHOTOS = 5;
      const squads = new Map<string, { total: number; photos: { name: string; avatar: string | null; guest?: boolean }[] }>();
      if (ids.length > 0) {
        const squadRows = await db
          .select({ matchId: matchPlayers.matchId, name: users.name, avatar: users.avatar, organizerId: matches.organizerId, userId: matchPlayers.userId, guests: matchPlayers.guests, pendingSeats: matchPlayers.pendingSeats })
          .from(matchPlayers)
          .innerJoin(users, eq(matchPlayers.userId, users.id))
          .innerJoin(matches, eq(matchPlayers.matchId, matches.id))
          .where(and(inArray(matchPlayers.matchId, ids), eq(matchPlayers.status, "confirmed"), eq(matchPlayers.paid, true)))
          .orderBy(asc(matchPlayers.joinedAt));
        for (const p of squadRows) {
          if (p.userId === p.organizerId) continue;
          const entry = squads.get(p.matchId) ?? { total: 0, photos: [] };
          // Cada entrada pagada es un lugar: el jugador y sus invitados (con silueta, no tienen foto).
          const seats = 1 + Math.max(0, p.guests - (p.pendingSeats ?? 0));
          for (let i = 0; i < seats; i++) {
            entry.total += 1;
            if (entry.photos.length < SQUAD_PHOTOS) entry.photos.push(i === 0 ? { name: p.name, avatar: p.avatar } : { name: "Invitado", avatar: null, guest: true });
          }
          squads.set(p.matchId, entry);
        }
      }
      const counts = await countsPromise;
      res.json(visible.map((r) => ({ ...r.match, venue: r.venue, organizerName: r.organizerName, organizerAvatar: r.organizerAvatar, confirmedCount: counts.get(r.match.id) ?? 0, squad: squads.get(r.match.id)?.photos ?? [], squadTotal: squads.get(r.match.id)?.total ?? 0 })));
    } catch (error) {
      console.error("[GET /api/matches] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los partidos" });
    }
  });

  app.get("/api/matches/mine", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [rows, activeGeo] = await Promise.all([db
        .select({ match: matches, venue: venues, playerStatus: matchPlayers.status, playerPaid: matchPlayers.paid, playerGuests: matchPlayers.guests, organizerName: users.name, organizerAvatar: users.avatar })
        .from(matchPlayers)
        .innerJoin(matches, eq(matchPlayers.matchId, matches.id))
        .innerJoin(venues, eq(matches.venueId, venues.id))
        .innerJoin(users, eq(matches.organizerId, users.id))
        .where(eq(matchPlayers.userId, userId))
        .orderBy(asc(matches.startsAt)), activeGeoDistricts()]);
      // Solo se aprueban partidos de las zonas activas: los proximos de otras zonas no se muestran (el historial se conserva).
      const now = Date.now();
      const visible = rows.filter((r) => r.match.startsAt.getTime() < now || inActiveGeo(activeGeo, r.venue));
      const counts = await confirmedCounts(visible.map((r) => r.match.id));
      rememberMatchIds(visible.map((r) => r.match));
      res.json(visible.map((r) => ({ ...r.match, venue: r.venue, organizerName: r.organizerName, organizerAvatar: r.organizerAvatar, playerStatus: r.playerStatus, playerPaid: !!r.playerPaid, playerGuests: r.playerGuests, confirmedCount: counts.get(r.match.id) ?? 0 })));
    } catch (error) {
      console.error("[GET /api/matches/mine] error:", error);
      res.status(500).json({ message: "No se pudieron cargar tus partidos" });
    }
  });

  app.get("/api/matches/:id", async (req, res) => {
    try {
      const viewerId = currentUserId(req);
      await releaseExpiredHoldsThrottled();
      const [row] = await db
        .select({ match: matches, venue: venues, organizerName: users.name, organizerAvatar: users.avatar, organizerBio: sql<string | null>`(select ph.host_bio from player_profiles ph where ph.user_id = ${matches.organizerId})` })
        .from(matches)
        .innerJoin(venues, eq(matches.venueId, venues.id))
        .innerJoin(users, eq(matches.organizerId, users.id))
        .where(eq(matches.id, req.params.id));
      if (!row) return res.status(404).json({ message: "Partido no encontrado" });

      const players = await db
        .select({ userId: matchPlayers.userId, name: users.name, avatar: users.avatar, status: matchPlayers.status, paid: matchPlayers.paid, receiptSeats: matchPlayers.receiptSeats, guests: matchPlayers.guests, guestNames: matchPlayers.guestNames, joinedAt: matchPlayers.joinedAt, confirmedAt: matchPlayers.confirmedAt, receiptStatus: matchPlayers.receiptStatus, pendingSeats: matchPlayers.pendingSeats, position: sql<string | null>`(select ph.position from player_profiles ph where ph.user_id = ${matchPlayers.userId})` })
        .from(matchPlayers)
        .innerJoin(users, eq(matchPlayers.userId, users.id))
        .where(eq(matchPlayers.matchId, row.match.id))
        .orderBy(asc(matchPlayers.joinedAt));
      res.json({
        ...row.match,
        venue: row.venue,
        organizerName: row.organizerName,
        organizerAvatar: row.organizerAvatar,
        organizerBio: row.organizerBio ?? null,
        // Cupo reservado sin pagar: hasta cuando se puede pagar antes de perderlo.
        players: players.map(({ confirmedAt, ...p }) => ({
          // Sin sesion (enlace compartido en redes): nombre, foto, cupos y si esta inscrito (paid), pero no los nombres de acompanantes ni el comprobante.
          ...(viewerId ? p : { ...p, guestNames: [], receiptStatus: null, receiptSeats: null, pendingSeats: 0 }),
          holdExpiresAt: viewerId && p.status === "confirmed" && (!p.paid || (p.pendingSeats ?? 0) > 0) && p.receiptStatus !== "pending" && p.userId !== row.match.organizerId && (confirmedAt ?? p.joinedAt) ? new Date((confirmedAt ?? p.joinedAt)!.getTime() + HOLD_MS).toISOString() : null,
        })),
        confirmedCount: players.filter((p) => p.status === "confirmed" && p.userId !== row.match.organizerId).reduce((n, p) => n + 1 + p.guests, 0),
      });
    } catch (error) {
      console.error("[GET /api/matches/:id] error:", error);
      res.status(500).json({ message: "No se pudo cargar el partido" });
    }
  });

  // Una vista de la pagina del partido. El cliente la envia una vez por pestana; el equipo interno no cuenta.
  // ponytail: sin deduplicar por IP en el servidor; abrir otra pestana suma otra vista.
  app.post("/api/matches/:id/view", async (req, res) => {
    try {
      const type = getAuthUser(req)?.userType;
      if (type !== "admin" && type !== "agent") {
        await db.update(matches).set({ viewCount: sql`${matches.viewCount} + 1` }).where(eq(matches.id, req.params.id));
      }
      res.status(204).end();
    } catch (error) {
      console.error("[POST /api/matches/:id/view] error:", error);
      res.status(500).json({ message: "No se pudo registrar la vista" });
    }
  });

  app.post("/api/matches", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      if (await isSuspended(userId)) return res.status(403).json({ message: "Tu cuenta está suspendida. Contacta a soporte." });
      // Solo los hosts crean partidos (se activa desde el perfil).
      const [profile] = await db.select({ isHost: playerProfiles.isHost }).from(playerProfiles).where(eq(playerProfiles.userId, userId));
      if (!profile?.isHost) return res.status(403).json({ message: "Activa tu perfil de host para crear partidos" });
      const parsed = insertMatchSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
      const [venue] = await db.select({ id: venues.id, district: venues.district, city: venues.city }).from(venues).where(and(eq(venues.id, parsed.data.venueId), eq(venues.isActive, true)));
      if (!venue) return res.status(400).json({ message: "La cancha no existe" });
      if (!inActiveGeo(await activeGeoDistricts(), venue)) return res.status(400).json({ message: "Esa zona aún no está habilitada para crear partidos" });

      const created = await db.transaction(async (tx) => {
        const [match] = await tx.insert(matches).values({
          ...parsed.data,
          description: parsed.data.description ?? null,
          mapsUrl: parsed.data.mapsUrl || null,
          pricePerPlayer: String(parsed.data.pricePerPlayer),
          organizerId: userId,
        }).returning();
        // El organizador entra confirmado.
        await tx.insert(matchPlayers).values({ matchId: match.id, userId, status: "confirmed" });
        return match;
      });
      res.status(201).json(created);
    } catch (error) {
      console.error("[POST /api/matches] error:", error);
      res.status(500).json({ message: "No se pudo crear el partido" });
    }
  });

  // El organizador agrega o cambia las notas (descripcion) de un partido suyo; el admin las ve y edita en su panel.
  app.patch("/api/matches/:id", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      if (await isSuspended(userId)) return res.status(403).json({ message: "Tu cuenta está suspendida. Contacta a soporte." });
      const parsed = z.object({ description: z.string().trim().max(MATCH_DESCRIPTION_MAX).nullable() }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
      const [updated] = await db
        .update(matches)
        .set({ description: parsed.data.description || null })
        .where(and(eq(matches.id, req.params.id), eq(matches.organizerId, userId)))
        .returning();
      if (!updated) return res.status(404).json({ message: "Partido no encontrado" });
      res.json(updated);
    } catch (error) {
      console.error("[PATCH /api/matches/:id] error:", error);
      res.status(500).json({ message: "No se pudo actualizar el partido" });
    }
  });

  // Anotarse: confirmado si hay cupo, si no, a suplentes. Bloquea la fila del partido para no sobrevender cupos.
  app.post("/api/matches/:id/join", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const [suspended] = await Promise.all([isSuspended(userId), releaseExpiredHolds()]);
      if (suspended) return res.status(403).json({ message: "Tu cuenta está suspendida. Contacta a soporte." });
      const parsed = z.object({
        paid: z.boolean().optional(),
        guests: z.number().int().min(0).max(GUESTS_MAX).optional(),
        requireSpots: z.boolean().optional(),
        guestNames: z.array(z.string().trim().min(1).max(GUEST_NAME_MAX)).max(GUESTS_MAX).optional(),
        // Compra adicional de quien ya pago: entradas extra pendientes de pago (0 los cancela).
        extra: z.number().int().min(0).max(GUESTS_MAX).optional(),
      }).safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
      const paidNow = parsed.data.paid ?? false;
      const guests = parsed.data.guests ?? 0;
      // Nombres de los acompañantes (mismo orden). Si no llegan, la plantilla muestra "Acompañante de ...".
      const namesGiven = parsed.data.guestNames !== undefined;
      const nameUpdate = (n: number) => (namesGiven ? { guestNames: (parsed.data.guestNames ?? []).slice(0, n) } : {});
      const seats = 1 + guests;
      const result = await db.transaction(async (tx) => {
        const [locked] = await tx
          .select({
            match: matches,
            // Entradas confirmadas (jugadores + acompañantes, sin el organizador), en la misma consulta que bloquea el partido.
            taken: sql<number>`coalesce((select sum(1 + mp.guests) from match_players mp where mp.match_id = ${matches.id} and mp.status = 'confirmed' and mp.user_id <> ${matches.organizerId}), 0)::int`,
          })
          .from(matches)
          .where(eq(matches.id, req.params.id))
          .for("update");
        const match = locked?.match;
        if (!match) return { error: 404 as const, message: "Partido no encontrado" };
        if (match.status === "cancelled" || match.status === "finished" || match.startsAt.getTime() <= Date.now()) {
          return { error: 409 as const, message: "Este partido ya no admite jugadores" };
        }
        const [existing] = await tx.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, userId)));
        if (existing) {
          // Compra adicional (como el cine): quien ya pago puede comprar mas entradas sin tocar lo pagado.
          // `extra` = entradas extra pendientes (0 los cancela); con paid: true se completa su pago.
          if (existing.paid && existing.status === "confirmed") {
            if (match.organizerId === userId) return { error: 409 as const, message: "Ya estás inscrito en este partido" };
            const pend = existing.pendingSeats ?? 0;
            if (parsed.data.extra !== undefined) {
              const target = parsed.data.extra;
              const delta = target - pend;
              if (delta > 0) {
                if (locked.taken + delta > match.maxPlayers) return { error: 409 as const, message: "No quedan entradas suficientes" };
                if (1 + existing.guests + delta > SEATS_PER_PERSON_MAX) return { error: 409 as const, message: `Máximo ${SEATS_PER_PERSON_MAX} entradas por persona` };
              }
              await tx.update(matchPlayers).set({
                guests: existing.guests + delta,
                pendingSeats: target,
                ...(delta > 0 ? { confirmedAt: new Date() } : {}),
                ...(delta !== 0 ? { receiptUrl: null, receiptStatus: null } : {}),
              }).where(eq(matchPlayers.id, existing.id));
              await tx.update(matches).set({ status: locked.taken + delta >= match.maxPlayers ? "full" : "open" }).where(eq(matches.id, match.id));
              return { status: existing.status };
            }
            if (paidNow && pend > 0) {
              await tx.update(matchPlayers).set({ pendingSeats: 0, receiptStatus: null }).where(eq(matchPlayers.id, existing.id));
              return { status: existing.status };
            }
          }
          // Primero se paga, luego esta el pase: quien ya estaba anotado sin pagar completa su pago aqui.
          if (paidNow && !existing.paid) {
            // Al pagar puede sumar acompañantes (cupos marcados en la plantilla): tienen que caber.
            const newGuests = Math.max(guests, existing.guests);
            if (existing.status === "confirmed" && newGuests > existing.guests) {
              const [{ taken }] = await tx
                .select({ taken: sql<number>`coalesce(sum(1 + ${matchPlayers.guests}), 0)::int` })
                .from(matchPlayers)
                .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.status, "confirmed"), ne(matchPlayers.userId, match.organizerId)));
              const total = taken + (newGuests - existing.guests);
              if (total > match.maxPlayers) return { error: 409 as const, message: "No quedan entradas suficientes" };
              if (total >= match.maxPlayers) await tx.update(matches).set({ status: "full" }).where(eq(matches.id, match.id));
            }
            await tx.update(matchPlayers).set({ paid: true, guests: newGuests, ...nameUpdate(newGuests) }).where(eq(matchPlayers.id, existing.id));
            return { status: existing.status };
          }
          // Reserva sin pagar: se puede cambiar la cantidad de cupos mientras dura (el plazo no se renueva).
          if (!paidNow && !existing.paid && existing.status === "confirmed" && guests !== existing.guests) {
            // Con un comprobante en revision se pueden SUMAR entradas, pero no bajar de las que ya cubre ese comprobante.
            if (existing.receiptStatus === "pending" && 1 + guests < (existing.receiptSeats ?? 1 + existing.guests)) {
              return { error: 409 as const, message: "No puedes quitar entradas que ya enviaste a revisión" };
            }
            const [{ taken }] = await tx
              .select({ taken: sql<number>`coalesce(sum(1 + ${matchPlayers.guests}), 0)::int` })
              .from(matchPlayers)
              .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.status, "confirmed"), ne(matchPlayers.userId, match.organizerId)));
            if (taken - existing.guests + guests > match.maxPlayers) return { error: 409 as const, message: "No quedan entradas suficientes" };
            await tx.update(matchPlayers).set({ guests, ...nameUpdate(guests) }).where(eq(matchPlayers.id, existing.id));
            await tx.update(matches).set({ status: taken - existing.guests + guests >= match.maxPlayers ? "full" : "open" }).where(eq(matches.id, match.id));
            return { status: existing.status };
          }
          return { error: 409 as const, message: "Ya estás inscrito en este partido" };
        }

        const n = locked.taken;
        // Todos los cupos de la inscripcion tienen que caber; si no, entra de suplente.
        const status = n + seats <= match.maxPlayers ? "confirmed" : "waitlist";
        // Quien ya pago no puede quedar de suplente: si sus cupos ya no caben (otro se inscribio antes), no se cobra.
        if (status === "waitlist" && (paidNow || parsed.data.requireSpots)) {
          const free = Math.max(0, match.maxPlayers - n);
          return { error: 409 as const, message: free === 0 ? "Ya no quedan entradas" : `Ya no quedan entradas suficientes (quedan ${free})` };
        }
        await tx.insert(matchPlayers).values({ matchId: match.id, userId, status, paid: paidNow, guests, ...nameUpdate(guests), confirmedAt: status === "confirmed" ? new Date() : null });
        if (status === "confirmed" && n + seats >= match.maxPlayers) {
          await tx.update(matches).set({ status: "full" }).where(eq(matches.id, match.id));
        }
        return { status };
      });
      if ("error" in result && result.error !== undefined) return res.status(result.error).json({ message: result.message });
      res.json({ status: result.status, paid: paidNow });
    } catch (error) {
      console.error("[POST /api/matches/:id/join] error:", error);
      res.status(500).json({ message: "No se pudo inscribir" });
    }
  });

  // Nombres de los acompañantes (opcionales; "" = sin nombre). Solo el dueño de la inscripcion y una posicion por cada acompañante.
  app.put("/api/matches/:id/guest-names", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const parsed = z.object({ guestNames: z.array(z.string().trim().max(GUEST_NAME_MAX)).max(GUESTS_MAX) }).safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ message: "Nombres no válidos" });
      const [row] = await db.select({ id: matchPlayers.id, guests: matchPlayers.guests, paid: matchPlayers.paid, pendingSeats: matchPlayers.pendingSeats }).from(matchPlayers).where(and(eq(matchPlayers.matchId, req.params.id), eq(matchPlayers.userId, userId)));
      if (!row) return res.status(404).json({ message: "No estás inscrito en este partido" });
      // Los entradas extra aun sin pagar (compra adicional) no llevan nombre hasta que se paguen.
      const named = row.guests - (row.paid ? (row.pendingSeats ?? 0) : 0);
      if (parsed.data.guestNames.length !== named) return res.status(400).json({ message: `Faltan nombres: tienes ${named} acompañante(s)` });
      await db.update(matchPlayers).set({ guestNames: parsed.data.guestNames }).where(eq(matchPlayers.id, row.id));
      res.json({ guestNames: parsed.data.guestNames });
    } catch (error) {
      console.error("[PUT /api/matches/:id/guest-names] error:", error);
      res.status(500).json({ message: "No se pudieron guardar los nombres" });
    }
  });

  // ---- Pago manual: cuentas donde transferir y envio del comprobante ----
  app.get("/api/pichangas/payment-accounts", async (req, res) => {
    if (!requireUser(req, res)) return;
    try {
      const rows = await db
        .select({ id: bankAccounts.id, bankName: bankAccounts.bankName, accountHolder: bankAccounts.accountHolder, accountNumber: bankAccounts.accountNumber, accountType: bankAccounts.accountType })
        .from(bankAccounts)
        .where(and(eq(bankAccounts.isActive, true), eq(bankAccounts.countryCode, DEFAULT_COUNTRY)));
      res.json(rows);
    } catch (error) {
      console.error("[GET /api/pichangas/payment-accounts] error:", error);
      res.status(500).json({ message: "No se pudieron cargar las cuentas de pago" });
    }
  });

  // El jugador sube la captura de su transferencia. El cupo (ya reservado al entrar al pago) queda "en verificacion": el plazo
  // de 10 min se congela hasta que el administrador apruebe (paid = true) o rechace (se reinicia el plazo para volver a enviar).
  const receiptUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: UPLOAD_MAX_BYTES, files: 1 },
    fileFilter: (_req, file, cb) => cb(null, IMAGE_MIME_TYPES.includes(file.mimetype)),
  });
  app.post("/api/matches/:id/receipt", (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    receiptUpload.single("receipt")(req, res, async (uploadError) => {
      try {
        if (uploadError) return res.status(400).json({ message: `La imagen pesa más de ${UPLOAD_MAX_MB} MB o no es válida` });
        if (!req.file) return res.status(400).json({ message: "Adjunta la captura de tu pago (JPG, PNG o WebP)" });
        if (await isSuspended(userId)) return res.status(403).json({ message: "Tu cuenta está suspendida. Contacta a soporte." });
        await releaseExpiredHolds();
        const [row] = await db.select({ id: matchPlayers.id, status: matchPlayers.status, paid: matchPlayers.paid, pendingSeats: matchPlayers.pendingSeats, guests: matchPlayers.guests }).from(matchPlayers).where(and(eq(matchPlayers.matchId, req.params.id), eq(matchPlayers.userId, userId)));
        if (!row) return res.status(409).json({ message: "Tu reserva venció. Vuelve al partido e inténtalo de nuevo." });
        if (row.paid && (row.pendingSeats ?? 0) === 0) return res.status(409).json({ message: "Tu pago ya está confirmado" });
        if (row.status !== "confirmed") return res.status(409).json({ message: "Pagas cuando te toque una entrada" });
        const buffer = await sharp(req.file.buffer).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
        let url: string;
        if (process.env.R2_ACCESS_KEY_ID || process.env.PRIVATE_OBJECT_DIR) {
          url = await new ObjectStorageService().uploadObjectEntity(buffer, "image/jpeg");
        } else if (process.env.VERCEL) {
          return res.status(503).json({ message: "Falta configurar el almacenamiento de objetos (R2) para subir comprobantes" });
        } else {
          const dir = path.join(process.cwd(), "uploads", "receipts");
          fs.mkdirSync(dir, { recursive: true });
          const name = `${randomUUID()}.jpg`;
          fs.writeFileSync(path.join(dir, name), buffer);
          url = `/uploads/receipts/${name}`;
        }
        // El comprobante cubre las entradas que se deben HOY: las extra pendientes (ya pagado lo anterior) o toda la reserva.
        const covers = row.paid ? row.pendingSeats ?? 0 : 1 + row.guests;
        await db.update(matchPlayers).set({ receiptUrl: url, receiptStatus: "pending", receiptAt: new Date(), receiptSeats: covers }).where(eq(matchPlayers.id, row.id));
        res.json({ receiptStatus: "pending" });
      } catch (error) {
        console.error("[POST /api/matches/:id/receipt] error:", error);
        res.status(500).json({ message: "No se pudo enviar el comprobante" });
      }
    });
  });

  // Bajarse: libera el cupo y asciende al primer suplente.
  app.delete("/api/matches/:id/join", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const result = await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, req.params.id)).for("update");
        if (!match) return { error: 404 as const, message: "Partido no encontrado" };
        if (match.organizerId === userId) return { error: 409 as const, message: "El anfitrión debe cancelar el partido, no bajarse" };

        const deleted = await tx
          .delete(matchPlayers)
          .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, userId)))
          .returning();
        if (deleted.length === 0) return { error: 404 as const, message: "No estabas inscrito" };

        if (deleted[0].status === "confirmed") {
          await promoteWaitlist(tx, match);
        }
        return { ok: true as const };
      });
      if ("error" in result && result.error !== undefined) return res.status(result.error).json({ message: result.message });
      res.json({ ok: true });
    } catch (error) {
      console.error("[DELETE /api/matches/:id/join] error:", error);
      res.status(500).json({ message: "No se pudo bajar del partido" });
    }
  });

  // ── Chats abiertos: general y preguntas al organizador de cada partido ──
  registerOpenChat(app, "/api/chat/general", async () => null);
  registerOpenChat(app, "/api/matches/:id/questions", async (req) => {
    const [match] = await db.select({ id: matches.id, status: matches.status }).from(matches).where(eq(matches.id, req.params.id));
    return match && match.status !== "cancelled" && match.status !== "finished" ? match.id : undefined;
  });

  // Lista de Chats: el ultimo mensaje de cada chat (los de mis partidos con cupo y el general) para mostrarlo como vista previa.
  app.get("/api/chats/previews", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const result = await db.execute(sql`
        select distinct on (mm.match_id) mm.match_id as "matchId", mm.body as "body", mm.user_id as "userId", mm.created_at as "createdAt", u.name as "name"
        from match_messages mm
        join users u on u.id = mm.user_id
        where mm.match_id in (
          select mp.match_id from match_players mp where mp.user_id = ${userId} and mp.status = 'confirmed' and mp.paid = true
          union
          select m.id from matches m where m.organizer_id = ${userId}
        )
        order by mm.match_id, mm.created_at desc`);
      const rows = ((result as unknown as { rows?: Record<string, unknown>[] }).rows ?? (result as unknown as Record<string, unknown>[])) as { matchId: string; body: string; userId: string; createdAt: string; name: string }[];
      const [general] = await db
        .select({ body: openMessages.body, userId: openMessages.userId, createdAt: openMessages.createdAt, name: users.name })
        .from(openMessages)
        .innerJoin(users, eq(openMessages.userId, users.id))
        .where(isNull(openMessages.matchId))
        .orderBy(sql`${openMessages.createdAt} desc`)
        .limit(1);
      res.json({
        general: general ?? null,
        matches: Object.fromEntries(rows.map(({ matchId, ...preview }) => [matchId, preview])),
      });
    } catch (error) {
      console.error("[GET /api/chats/previews] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los chats" });
    }
  });

  // ── Chat del partido (Camerino & Coordinacion) ──
  app.get("/api/matches/:id/messages", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      if (!(await isMatchMember(req.params.id, userId))) return res.status(403).json({ message: "Solo quienes tienen entrada ven este chat" });
      const rows = await db
        .select({
          id: matchMessages.id, userId: matchMessages.userId, body: matchMessages.body, createdAt: matchMessages.createdAt,
          name: users.name, avatar: users.avatar,
        })
        .from(matchMessages)
        .innerJoin(users, eq(matchMessages.userId, users.id))
        .where(eq(matchMessages.matchId, req.params.id))
        .orderBy(sql`${matchMessages.createdAt} desc`)
        .limit(200);
      res.json(rows.reverse());
    } catch (error) {
      console.error("[GET /api/matches/:id/messages] error:", error);
      res.status(500).json({ message: "No se pudo cargar el chat" });
    }
  });

  app.post("/api/matches/:id/messages", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      const parsed = z.object({ body: z.string().trim().min(1).max(MESSAGE_MAX) }).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Escribe un mensaje de hasta 500 caracteres" });
      if (chatPostedTooFast(userId)) return res.status(429).json({ message: "Espera un momento antes de enviar otro mensaje" });
      if (!(await isMatchMember(req.params.id, userId))) return res.status(403).json({ message: "Solo quienes tienen entrada escriben en este chat" });

      const [user] = await db.select({ name: users.name, avatar: users.avatar, status: users.status }).from(users).where(eq(users.id, userId));
      if (!isAccountActive(user?.status)) return res.status(403).json({ message: "Tu cuenta no puede escribir en el chat" });
      const [message] = await db
        .insert(matchMessages)
        .values({ matchId: req.params.id, userId, body: parsed.data.body })
        .returning();
      res.status(201).json({ ...message, name: user?.name ?? "", avatar: user?.avatar ?? null });
    } catch (error) {
      console.error("[POST /api/matches/:id/messages] error:", error);
      res.status(500).json({ message: "No se pudo enviar el mensaje" });
    }
  });

  // ───── Perfil y panel del anfitrion (perfil distinto del de jugador; solo quien tiene el rol de host) ─────
  const requireHost = async (req: Request, res: Response): Promise<string | null> => {
    const userId = requireUser(req, res);
    if (!userId) return null;
    const [p] = await db.select({ isHost: playerProfiles.isHost }).from(playerProfiles).where(eq(playerProfiles.userId, userId));
    if (!p?.isHost) { res.status(403).json({ message: "Solo los anfitriones acceden a esta sección" }); return null; }
    return userId;
  };

  app.get("/api/host/profile", async (req, res) => {
    const userId = await requireHost(req, res);
    if (!userId) return;
    try {
      const [row] = await db.select({ bio: playerProfiles.hostBio, since: playerProfiles.hostSince }).from(playerProfiles).where(eq(playerProfiles.userId, userId));
      res.json({ bio: row?.bio ?? null, hostSince: row?.since ?? null });
    } catch (error) {
      console.error("[GET /api/host/profile] error:", error);
      res.status(500).json({ message: "No se pudo cargar tu perfil de anfitrión" });
    }
  });

  app.put("/api/host/profile", async (req, res) => {
    const userId = await requireHost(req, res);
    if (!userId) return;
    try {
      const parsed = z.object({ bio: z.string().trim().max(BIO_MAX, `La presentación admite hasta ${BIO_MAX} caracteres`).nullable() }).safeParse(req.body ?? {});
      if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Datos inválidos" });
      const bio = parsed.data.bio || null;
      await db.update(playerProfiles).set({ hostBio: bio, updatedAt: new Date() }).where(eq(playerProfiles.userId, userId));
      res.json({ bio });
    } catch (error) {
      console.error("[PUT /api/host/profile] error:", error);
      res.status(500).json({ message: "No se pudo guardar tu perfil de anfitrión" });
    }
  });

  // Panel del anfitrion: estadisticas y sus partidos con inscritos, entradas pagadas/por pagar y lo cobrado.
  app.get("/api/host/dashboard", async (req, res) => {
    const userId = await requireHost(req, res);
    if (!userId) return;
    try {
      const rows = await db
        .select({ match: matches, venue: venues, organizerName: users.name, organizerAvatar: users.avatar })
        .from(matches)
        .innerJoin(venues, eq(matches.venueId, venues.id))
        .innerJoin(users, eq(matches.organizerId, users.id))
        .where(eq(matches.organizerId, userId))
        .orderBy(desc(matches.startsAt));
      const ids = rows.map((r) => r.match.id);
      const seats = new Map<string, { paid: number; unpaid: number; waitlist: number; players: Set<string> }>();
      if (ids.length > 0) {
        const mp = await db
          .select({ matchId: matchPlayers.matchId, userId: matchPlayers.userId, status: matchPlayers.status, paid: matchPlayers.paid, guests: matchPlayers.guests, pendingSeats: matchPlayers.pendingSeats })
          .from(matchPlayers)
          .where(and(inArray(matchPlayers.matchId, ids), ne(matchPlayers.userId, userId)));
        for (const r of mp) {
          const e = seats.get(r.matchId) ?? { paid: 0, unpaid: 0, waitlist: 0, players: new Set<string>() };
          if (r.status === "waitlist") e.waitlist += 1 + r.guests;
          else if (r.paid) { e.paid += 1 + r.guests - (r.pendingSeats ?? 0); e.unpaid += r.pendingSeats ?? 0; e.players.add(r.userId); }
          else { e.unpaid += 1 + r.guests; e.players.add(r.userId); }
          seats.set(r.matchId, e);
        }
      }
      const counts = await confirmedCounts(ids);
      rememberMatchIds(rows.map((r) => r.match));
      const now = Date.now();
      const matchesOut = rows.map((r) => {
        const e = seats.get(r.match.id) ?? { paid: 0, unpaid: 0, waitlist: 0, players: new Set<string>() };
        return {
          ...r.match, venue: r.venue, organizerName: r.organizerName, organizerAvatar: r.organizerAvatar,
          confirmedCount: counts.get(r.match.id) ?? 0,
          paidSeats: e.paid, unpaidSeats: e.unpaid, waitlistSeats: e.waitlist,
          revenue: e.paid * Number(r.match.pricePerPlayer),
        };
      });
      const live = matchesOut.filter((m) => m.status !== "cancelled");
      const ended = (m: (typeof matchesOut)[number]) => m.startsAt.getTime() + m.durationMinutes * MINUTE_MS <= now;
      const uniquePlayers = new Set<string>();
      for (const e of seats.values()) for (const p of e.players) uniquePlayers.add(p);
      const stats = {
        total: matchesOut.length,
        // Proximos = aun no empezaron; en juego = empezaron y no terminaron (ya no admiten inscripciones); jugados = terminaron.
        upcoming: live.filter((m) => m.startsAt.getTime() > now).length,
        live: live.filter((m) => m.startsAt.getTime() <= now && !ended(m)).length,
        played: live.filter(ended).length,
        cancelled: matchesOut.length - live.length,
        players: uniquePlayers.size,
        seatsPaid: live.reduce((n, m) => n + m.paidSeats, 0),
        revenue: live.reduce((n, m) => n + m.revenue, 0),
        occupancy: live.length ? Math.round((live.reduce((n, m) => n + Math.min(1, m.confirmedCount / Math.max(1, m.maxPlayers)), 0) / live.length) * 100) : 0,
      };
      res.json({ stats, matches: matchesOut });
    } catch (error) {
      console.error("[GET /api/host/dashboard] error:", error);
      res.status(500).json({ message: "No se pudo cargar tu panel de anfitrión" });
    }
  });

  app.post("/api/matches/:id/cancel", async (req, res) => {
    const userId = requireUser(req, res);
    if (!userId) return;
    try {
      // Un partido que ya termino no se cancela (queda como finalizado).
      const [current] = await db.select({ startsAt: matches.startsAt, durationMinutes: matches.durationMinutes }).from(matches).where(and(eq(matches.id, req.params.id), eq(matches.organizerId, userId)));
      if (current && current.startsAt.getTime() + current.durationMinutes * MINUTE_MS <= Date.now()) return res.status(409).json({ message: "El partido ya terminó: no se puede cancelar" });
      const [updated] = await db
        .update(matches)
        .set({ status: "cancelled" })
        .where(and(eq(matches.id, req.params.id), eq(matches.organizerId, userId)))
        .returning();
      if (!updated) return res.status(404).json({ message: "Partido no encontrado o no eres el anfitrión" });
      res.json(updated);
    } catch (error) {
      console.error("[POST /api/matches/:id/cancel] error:", error);
      res.status(500).json({ message: "No se pudo cancelar el partido" });
    }
  });
}

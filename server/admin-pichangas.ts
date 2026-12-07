import { ADMIN_SETTABLE_STATUSES } from "@shared/status";
import { UPLOAD_MAX_BYTES, UPLOAD_MAX_MB, EMAIL_MAX, PHONE_DIGITS, USER_NAME_MAX } from "@shared/limits";
import { MAIN_ADMIN_EMAIL } from "@shared/admin";
import type { Express, Request, Response } from "express";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { PLAYER_POSITIONS, playerProfileFields, venues, matches, matchPlayers, users, playerProfiles, insertMatchSchema, insertVenueSchema } from "@shared/schema";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { districtCodesUnder } from "@shared/peru-geo";
import { RUN_MIGRATIONS } from "./runtime";
import multer from "multer";
import sharp from "sharp";
import { ObjectStorageService } from "./object_storage";
import { requireAdminUser } from "./auth-guards";
import { getAuthUser } from "./auth-user";
import { promoteWaitlist } from "./pichangas";

// Portadas de partido: se reciben en memoria (tope UPLOAD_MAX_MB), se recortan a 16:9 y se guardan en el almacenamiento de objetos
// cuando esta configurado (R2/GCS, produccion); sin el (desarrollo local) se escriben en uploads/pichangas/.
const coverUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});
const hasObjectStorage = () => !!(process.env.R2_ACCESS_KEY_ID || process.env.PRIVATE_OBJECT_DIR);

// Igual que el esquema publico, pero al editar la fecha puede ser pasada (corregir un partido ya jugado); al crear se exige futura aparte.
const adminMatchSchema = insertMatchSchema.extend({ startsAt: z.coerce.date() });

// Panel de administracion de Pichangas. Todo cuelga de /api/admin/*: el RBAC central de routes.ts ya responde 401/403 a quien
// no es administrador; aqui se vuelve a comprobar (requireAdminUser) por si el orden de registro cambia.

/** Distritos del Peru activados por el administrador (solo se guardan los activos). Aditiva e idempotente. */
async function ensureGeoTable() {
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS geo_active_districts (code varchar(6) PRIMARY KEY, activated_at timestamp DEFAULT now())`);
  } catch (error) {
    console.error("[Geo] no se pudo crear geo_active_districts:", error);
  }
}

async function activeDistrictCodes(): Promise<string[]> {
  const result = await db.execute(sql`select code from geo_active_districts order by code`);
  const rows = ((result as unknown as { rows?: { code: string }[] }).rows ?? (result as unknown as { code: string }[])) as { code: string }[];
  return rows.map((r) => r.code);
}

/** Opciones de filtro del feed que el administrador apago (solo se guardan las apagadas). Aditiva e idempotente. */
async function ensureFilterOptionsTable() {
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS disabled_filter_options (kind varchar(20) NOT NULL, value varchar(30) NOT NULL, PRIMARY KEY (kind, value))`);
  } catch (error) {
    console.error("[Filtros] no se pudo crear disabled_filter_options:", error);
  }
}

async function disabledFilterOptions(): Promise<{ kind: string; value: string }[]> {
  try {
    const result = await db.execute(sql`select kind, value from disabled_filter_options order by kind, value`);
    return ((result as unknown as { rows?: { kind: string; value: string }[] }).rows ?? (result as unknown as { kind: string; value: string }[])) as { kind: string; value: string }[];
  } catch {
    return []; // la tabla aun no existe: todo habilitado
  }
}

export function registerAdminPichangas(app: Express) {
  if (RUN_MIGRATIONS) { void ensureGeoTable(); void ensureFilterOptionsTable(); }

  // Que opciones de los filtros del feed estan apagadas (lo leen los jugadores para ocultarlas).
  app.get("/api/filter-options", async (_req, res) => {
    res.json({ disabled: await disabledFilterOptions() });
  });

  // Enciende o apaga UNA opcion de filtro (cuando, format, level, gender).
  app.put("/api/admin/pichangas/filter-options", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = z.object({
      kind: z.enum(["when", "format", "level", "gender"]),
      value: z.string().regex(/^[a-z0-9_]{1,30}$/),
      enabled: z.boolean(),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Opción no válida" });
    const { kind, value, enabled } = parsed.data;
    try {
      if (enabled) await db.execute(sql`delete from disabled_filter_options where kind = ${kind} and value = ${value}`);
      else await db.execute(sql`insert into disabled_filter_options (kind, value) values (${kind}, ${value}) on conflict do nothing`);
      res.json({ disabled: await disabledFilterOptions() });
    } catch (error) {
      console.error("[PUT /api/admin/pichangas/filter-options] error:", error);
      res.status(500).json({ message: "No se pudo guardar el filtro" });
    }
  });

  // Geografia: que departamentos, provincias y distritos del Peru estan activos.
  app.get("/api/admin/pichangas/geo", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      res.json({ active: await activeDistrictCodes() });
    } catch (error) {
      console.error("[GET /api/admin/pichangas/geo] error:", error);
      res.status(500).json({ message: "No se pudo cargar la geografía" });
    }
  });

  // Guarda la lista completa de distritos activos (el panel edita un borrador y lo confirma con un boton).
  app.put("/api/admin/pichangas/geo", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = z.object({ active: z.array(z.string().regex(/^[0-9]{6}$/)).max(5000) }).safeParse(req.body); // limit-ok: tope de distritos del Peru
    if (!parsed.success) return res.status(400).json({ message: "Lista de zonas no válida" });
    const valid = new Set(districtCodesUnder(""));
    const codes = Array.from(new Set(parsed.data.active));
    if (codes.some((c) => !valid.has(c))) return res.status(400).json({ message: "Hay zonas que no existen" });
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`delete from geo_active_districts`);
        if (codes.length > 0) await tx.execute(sql`insert into geo_active_districts (code) values ${sql.join(codes.map((c) => sql`(${c})`), sql`, `)}`);
      });
      res.json({ active: await activeDistrictCodes() });
    } catch (error) {
      console.error("[PUT /api/admin/pichangas/geo] error:", error);
      res.status(500).json({ message: "No se pudo guardar la geografía" });
    }
  });

  // Sube UNA portada y devuelve su URL; el formulario la agrega a la lista de portadas del partido.
  app.post("/api/admin/pichangas/matches/cover", async (req, res) => {
    // Admin o host: quien puede crear partidos puede subir sus portadas.
    const sessionUser = getAuthUser(req);
    if (!sessionUser) return res.status(401).json({ message: "Inicia sesión para continuar" });
    if (sessionUser.userType !== "admin") {
      const [profile] = await db.select({ isHost: playerProfiles.isHost }).from(playerProfiles).where(eq(playerProfiles.userId, sessionUser.id));
      if (!profile?.isHost) return res.status(403).json({ message: "Solo el administrador y los hosts suben portadas" });
    }
    coverUpload.single("cover")(req, res, async (uploadError) => {
      try {
        if (uploadError) return res.status(400).json({ message: `La imagen pesa más de ${UPLOAD_MAX_MB} MB o no es válida` });
        if (!req.file) return res.status(400).json({ message: "Sube una imagen JPG, PNG o WebP" });
        const buffer = await sharp(req.file.buffer).rotate().resize(1600, 900, { fit: "cover", position: "center" }).jpeg({ quality: 82 }).toBuffer();
        if (hasObjectStorage()) {
          const url = await new ObjectStorageService().uploadObjectEntity(buffer, "image/jpeg");
          return res.json({ url });
        }
        if (process.env.VERCEL) return res.status(503).json({ message: "Falta configurar el almacenamiento de objetos (R2) para subir portadas" });
        const dir = path.join(process.cwd(), "uploads", "pichangas");
        fs.mkdirSync(dir, { recursive: true });
        const name = `${randomUUID()}.jpg`;
        fs.writeFileSync(path.join(dir, name), buffer);
        res.json({ url: `/uploads/pichangas/${name}` });
      } catch (error) {
        console.error("[POST /api/admin/pichangas/matches/cover] error:", error);
        res.status(500).json({ message: "No se pudo subir la portada" });
      }
    });
  });

  // Foto de perfil de un jugador (la cambia el administrador): se recorta a 400x400 y se guarda igual que las portadas.
  app.post("/api/admin/pichangas/players/:id/photo", (req, res) => {
    if (!requireAdminUser(req, res)) return;
    coverUpload.single("photo")(req, res, async (uploadError) => {
      try {
        if (uploadError) return res.status(400).json({ message: `La imagen pesa más de ${UPLOAD_MAX_MB} MB o no es válida` });
        if (!req.file) return res.status(400).json({ message: "Sube una imagen JPG, PNG o WebP" });
        const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, req.params.id));
        if (!u) return res.status(404).json({ message: "El jugador no existe" });
        const buffer = await sharp(req.file.buffer).rotate().resize(400, 400, { fit: "cover", position: "attention" }).jpeg({ quality: 85 }).toBuffer();
        let avatar: string;
        if (hasObjectStorage()) {
          avatar = await new ObjectStorageService().uploadObjectEntity(buffer, "image/jpeg");
        } else if (process.env.VERCEL) {
          return res.status(503).json({ message: "Falta configurar el almacenamiento de objetos (R2) para subir fotos" });
        } else {
          const dir = path.join(process.cwd(), "uploads", "pichangas");
          fs.mkdirSync(dir, { recursive: true });
          const name = `${randomUUID()}.jpg`;
          fs.writeFileSync(path.join(dir, name), buffer);
          avatar = `/uploads/pichangas/${name}`;
        }
        await db.update(users).set({ avatar }).where(eq(users.id, u.id));
        res.json({ avatar });
      } catch (error) {
        console.error("[POST /api/admin/pichangas/players/:id/photo] error:", error);
        res.status(500).json({ message: "No se pudo subir la foto" });
      }
    });
  });

  // Pagos manuales: comprobantes que subieron los jugadores. Aprobar marca el cupo como pagado; rechazar reinicia el plazo de
  // 10 min para que el jugador vuelva a enviarlo (si no lo hace, la entrada se libera solo).
  app.get("/api/admin/pichangas/receipts", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const rows = await db
        .select({
          id: matchPlayers.id, receiptUrl: matchPlayers.receiptUrl, receiptStatus: matchPlayers.receiptStatus, receiptAt: matchPlayers.receiptAt,
          guests: matchPlayers.guests, paid: matchPlayers.paid, pendingSeats: matchPlayers.pendingSeats,
          playerName: users.name, playerEmail: users.email, playerAvatar: users.avatar,
          matchId: matches.id, matchTitle: matches.title, startsAt: matches.startsAt, pricePerPlayer: matches.pricePerPlayer,
        })
        .from(matchPlayers)
        .innerJoin(users, eq(matchPlayers.userId, users.id))
        .innerJoin(matches, eq(matchPlayers.matchId, matches.id))
        .where(sql`${matchPlayers.receiptUrl} IS NOT NULL`)
        .orderBy(desc(matchPlayers.receiptAt))
        .limit(200);
      res.json(rows.map((r) => ({
        ...r,
        // Compra adicional: se cobran solo los entradas extra (pendingSeats); si no, la inscripcion completa.
        status: r.receiptStatus === "pending" ? "pending" : r.paid && r.pendingSeats === 0 ? "approved" : "rejected",
        amount: Number(r.pricePerPlayer ?? 0) * (r.pendingSeats > 0 ? r.pendingSeats : 1 + r.guests),
      })));
    } catch (error) {
      console.error("[GET /api/admin/pichangas/receipts] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los pagos" });
    }
  });

  app.post("/api/admin/pichangas/receipts/:id/:action", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const action = req.params.action;
    if (action !== "approve" && action !== "reject") return res.status(400).json({ message: "Acción inválida" });
    try {
      const [row] = await db.select({ id: matchPlayers.id, receiptStatus: matchPlayers.receiptStatus, paid: matchPlayers.paid, pendingSeats: matchPlayers.pendingSeats, guests: matchPlayers.guests, receiptSeats: matchPlayers.receiptSeats }).from(matchPlayers).where(eq(matchPlayers.id, req.params.id));
      if (!row) return res.status(404).json({ message: "La entrada ya no existe (su reserva venció)" });
      if (row.paid && row.pendingSeats === 0) return res.status(409).json({ message: "Este pago ya estaba aprobado" });
      if (row.receiptStatus !== "pending") return res.status(409).json({ message: "Este comprobante ya fue revisado" });
      if (action === "approve") {
        // El comprobante cubre solo las entradas que decia (receipt_seats). Si el jugador sumo mas mientras se revisaba,
        // esas quedan como entradas extra pendientes de pago (con su plazo); nunca se dan por pagadas sin comprobante.
        const total = 1 + row.guests;
        const covered = !row.paid ? Math.min(row.receiptSeats ?? total, total) : total;
        const extra = total - covered;
        await db.update(matchPlayers).set(
          extra > 0 && !row.paid
            ? { paid: true, receiptStatus: null, receiptUrl: null, receiptSeats: null, pendingSeats: extra, confirmedAt: new Date() }
            : { paid: true, receiptStatus: null, receiptSeats: null, pendingSeats: 0 },
        ).where(eq(matchPlayers.id, row.id));
      } else {
        await db.update(matchPlayers).set({ receiptStatus: "rejected", confirmedAt: new Date() }).where(eq(matchPlayers.id, row.id));
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("[POST /api/admin/pichangas/receipts/:id/:action] error:", error);
      res.status(500).json({ message: "No se pudo actualizar el pago" });
    }
  });

  // Resumen: cifras clave y partidos por ciudad.
  app.get("/api/admin/pichangas/overview", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const now = new Date();
      const [players] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(sql`${users.email} <> ${MAIN_ADMIN_EMAIL}`);
      const [venueStats] = await db
        .select({ active: sql<number>`count(*) filter (where ${venues.isActive})::int`, pending: sql<number>`count(*) filter (where not ${venues.isActive})::int` })
        .from(venues);

      // Por partido: cupos confirmados (para ocupacion e ingreso estimado).
      const rows = await db
        .select({
          id: matches.id, city: venues.city, status: matches.status, startsAt: matches.startsAt,
          maxPlayers: matches.maxPlayers, price: matches.pricePerPlayer,
          confirmed: sql<number>`count(${matchPlayers.id}) filter (where ${matchPlayers.status} = 'confirmed')::int`,
          waitlist: sql<number>`count(${matchPlayers.id}) filter (where ${matchPlayers.status} = 'waitlist' and ${matchPlayers.userId} <> ${matches.organizerId})::int`,
        })
        .from(matches)
        .innerJoin(venues, eq(matches.venueId, venues.id))
        .leftJoin(matchPlayers, eq(matchPlayers.matchId, matches.id))
        .groupBy(matches.id, venues.city);

      const live = rows.filter((r) => r.status !== "cancelled");
      const upcoming = live.filter((r) => r.startsAt.getTime() >= now.getTime() && r.status !== "finished");
      const spots = upcoming.reduce((a, r) => a + r.maxPlayers, 0);
      const filled = upcoming.reduce((a, r) => a + Math.min(r.confirmed, r.maxPlayers), 0);
      const revenue = live.reduce((a, r) => a + Math.min(r.confirmed, r.maxPlayers) * Number(r.price), 0);

      const byCity = new Map<string, { city: string; matches: number; players: number }>();
      for (const r of live) {
        const c = byCity.get(r.city) ?? { city: r.city, matches: 0, players: 0 };
        c.matches += 1;
        c.players += Math.min(r.confirmed, r.maxPlayers);
        byCity.set(r.city, c);
      }

      res.json({
        players: players.n,
        activeVenues: venueStats.active,
        pendingVenues: venueStats.pending,
        upcomingMatches: upcoming.length,
        totalMatches: rows.length,
        cancelledMatches: rows.length - live.length,
        occupancy: spots > 0 ? Math.round((filled / spots) * 100) : 0,
        waitlistTotal: upcoming.reduce((a, r) => a + r.waitlist, 0),
        estimatedRevenue: Math.round(revenue),
        byCity: Array.from(byCity.values()).sort((a, b) => b.matches - a.matches),
      });
    } catch (error) {
      console.error("[GET /api/admin/pichangas/overview] error:", error);
      res.status(500).json({ message: "No se pudo cargar el resumen" });
    }
  });

  // Todos los partidos (cualquier estado), los proximos primero.
  app.get("/api/admin/pichangas/matches", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const rows = await db
        .select({
          match: matches, venue: venues, organizerName: users.name,
          confirmedCount: sql<number>`coalesce(sum(1 + ${matchPlayers.guests}) filter (where ${matchPlayers.status} = 'confirmed' and ${matchPlayers.userId} <> ${matches.organizerId}), 0)::int`,
          waitlistCount: sql<number>`count(${matchPlayers.id}) filter (where ${matchPlayers.status} = 'waitlist')::int`,
        })
        .from(matches)
        .innerJoin(venues, eq(matches.venueId, venues.id))
        .innerJoin(users, eq(matches.organizerId, users.id))
        .leftJoin(matchPlayers, eq(matchPlayers.matchId, matches.id))
        .groupBy(matches.id, venues.id, users.id)
        .orderBy(desc(matches.startsAt))
        .limit(300);
      res.json(rows.map((r) => ({ ...r.match, venue: r.venue, organizerName: r.organizerName, confirmedCount: r.confirmedCount, waitlistCount: r.waitlistCount })));
    } catch (error) {
      console.error("[GET /api/admin/pichangas/matches] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los partidos" });
    }
  });

  // Crear (el admin queda como organizador; no ocupa cupo), editar y eliminar partidos.
  app.post("/api/admin/pichangas/matches", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const parsed = adminMatchSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
      if (parsed.data.startsAt.getTime() <= Date.now()) return res.status(400).json({ message: "La fecha debe ser futura" });
      const [venue] = await db.select({ id: venues.id }).from(venues).where(eq(venues.id, parsed.data.venueId));
      if (!venue) return res.status(400).json({ message: "La cancha no existe" });
      const [created] = await db.insert(matches).values({
        ...parsed.data,
        description: parsed.data.description ?? null,
        mapsUrl: parsed.data.mapsUrl || null,
        pricePerPlayer: String(parsed.data.pricePerPlayer),
        organizerId: getAuthUser(req)!.id,
      }).returning();
      res.status(201).json(created);
    } catch (error) {
      console.error("[POST /api/admin/pichangas/matches] error:", error);
      res.status(500).json({ message: "No se pudo crear el partido" });
    }
  });

  app.patch("/api/admin/pichangas/matches/:id", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const parsed = adminMatchSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
      const [venue] = await db.select({ id: venues.id }).from(venues).where(eq(venues.id, parsed.data.venueId));
      if (!venue) return res.status(400).json({ message: "La cancha no existe" });
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(matchPlayers)
        .where(and(eq(matchPlayers.matchId, req.params.id), eq(matchPlayers.status, "confirmed")));
      if (parsed.data.maxPlayers < n) return res.status(400).json({ message: `Ya hay ${n} jugadores confirmados: el total de entradas no puede ser menor` });
      const [updated] = await db
        .update(matches)
        .set({ ...parsed.data, description: parsed.data.description ?? null, mapsUrl: parsed.data.mapsUrl || null, pricePerPlayer: String(parsed.data.pricePerPlayer) })
        .where(eq(matches.id, req.params.id))
        .returning();
      if (!updated) return res.status(404).json({ message: "Partido no encontrado" });
      res.json(updated);
    } catch (error) {
      console.error("[PATCH /api/admin/pichangas/matches/:id] error:", error);
      res.status(500).json({ message: "No se pudo actualizar el partido" });
    }
  });

  // Eliminar es definitivo: borra tambien sus jugadores y mensajes (ON DELETE CASCADE).
  app.delete("/api/admin/pichangas/matches/:id", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const [deleted] = await db.delete(matches).where(eq(matches.id, req.params.id)).returning({ id: matches.id });
      if (!deleted) return res.status(404).json({ message: "Partido no encontrado" });
      res.json({ ok: true });
    } catch (error) {
      console.error("[DELETE /api/admin/pichangas/matches/:id] error:", error);
      res.status(500).json({ message: "No se pudo eliminar el partido" });
    }
  });

  app.post("/api/admin/pichangas/matches/:id/cancel", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const [updated] = await db
        .update(matches)
        .set({ status: "cancelled" })
        .where(and(eq(matches.id, req.params.id), ne(matches.status, "finished")))
        .returning();
      if (!updated) return res.status(404).json({ message: "Partido no encontrado o ya terminado" });
      res.json(updated);
    } catch (error) {
      console.error("[POST /api/admin/pichangas/matches/:id/cancel] error:", error);
      res.status(500).json({ message: "No se pudo cancelar el partido" });
    }
  });

  // Inscritos de un partido para el panel: con nombres de acompañantes, comprobante y el id de la inscripcion (aprobar o rechazar el pago).
  app.get("/api/admin/pichangas/matches/:id/players", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const rows = await db
        .select({
          id: matchPlayers.id, userId: matchPlayers.userId, name: users.name, avatar: users.avatar, email: users.email,
          status: matchPlayers.status, paid: matchPlayers.paid, guests: matchPlayers.guests, guestNames: matchPlayers.guestNames,
          receiptStatus: matchPlayers.receiptStatus, receiptUrl: matchPlayers.receiptUrl, pendingSeats: matchPlayers.pendingSeats,
          joinedAt: matchPlayers.joinedAt,
        })
        .from(matchPlayers)
        .innerJoin(users, eq(matchPlayers.userId, users.id))
        .innerJoin(matches, eq(matchPlayers.matchId, matches.id))
        .where(and(eq(matchPlayers.matchId, req.params.id), ne(matchPlayers.userId, matches.organizerId)))
        .orderBy(asc(matchPlayers.joinedAt));
      res.json(rows);
    } catch (error) {
      console.error("[GET /api/admin/pichangas/matches/:id/players] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los inscritos" });
    }
  });

  // Quitar a un inscrito (con sus acompañantes): libera sus cupos y asciende a los suplentes, igual que si se bajara el mismo.
  app.delete("/api/admin/pichangas/matches/:id/players/:userId", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const result = await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, req.params.id)).for("update");
        if (!match) return { error: 404 as const, message: "Partido no encontrado" };
        if (match.organizerId === req.params.userId) return { error: 409 as const, message: "El organizador no ocupa cupo: no se puede quitar" };
        const [deleted] = await tx
          .delete(matchPlayers)
          .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, req.params.userId)))
          .returning();
        if (!deleted) return { error: 404 as const, message: "Ese jugador ya no está inscrito" };
        if (deleted.status === "confirmed" && match.status !== "cancelled" && match.status !== "finished") await promoteWaitlist(tx, match);
        return { ok: true as const };
      });
      if ("error" in result && result.error !== undefined) return res.status(result.error).json({ message: result.message });
      res.json({ ok: true });
    } catch (error) {
      console.error("[DELETE /api/admin/pichangas/matches/:id/players/:userId] error:", error);
      res.status(500).json({ message: "No se pudo quitar al jugador" });
    }
  });

  // Canchas (activas y pendientes de revision) con su cantidad de partidos.
  app.get("/api/admin/pichangas/venues", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const rows = await db
        .select({ venue: venues, matchCount: sql<number>`count(${matches.id})::int`, creatorName: users.name })
        .from(venues)
        .leftJoin(matches, eq(matches.venueId, venues.id))
        .leftJoin(users, eq(venues.createdBy, users.id))
        .groupBy(venues.id, users.id)
        .orderBy(asc(venues.isActive), asc(venues.city), asc(venues.district), asc(venues.name));
      res.json(rows.map((r) => ({ ...r.venue, matchCount: r.matchCount, creatorName: r.creatorName })));
    } catch (error) {
      console.error("[GET /api/admin/pichangas/venues] error:", error);
      res.status(500).json({ message: "No se pudieron cargar las canchas" });
    }
  });

  // Crear, editar y eliminar canchas. El PATCH acepta solo { isActive } (aprobar/desactivar) o la cancha completa.
  app.post("/api/admin/pichangas/venues", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = insertVenueSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
    try {
      const [created] = await db.insert(venues).values({ ...parsed.data, isActive: parsed.data.isActive ?? true, createdBy: getAuthUser(req)!.id }).returning();
      res.status(201).json(created);
    } catch (error) {
      console.error("[POST /api/admin/pichangas/venues] error:", error);
      res.status(500).json({ message: "No se pudo crear la cancha" });
    }
  });

  app.patch("/api/admin/pichangas/venues/:id", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const onlyActive = z.object({ isActive: z.boolean() }).safeParse(req.body);
    const full = onlyActive.success ? null : insertVenueSchema.safeParse(req.body);
    if (!onlyActive.success && !full?.success) return res.status(400).json({ message: "Datos inválidos" });
    try {
      const changes = onlyActive.success ? { isActive: onlyActive.data.isActive } : full!.data!;
      const [updated] = await db.update(venues).set(changes).where(eq(venues.id, req.params.id)).returning();
      if (!updated) return res.status(404).json({ message: "Cancha no encontrada" });
      res.json(updated);
    } catch (error) {
      console.error("[PATCH /api/admin/pichangas/venues/:id] error:", error);
      res.status(500).json({ message: "No se pudo actualizar la cancha" });
    }
  });

  // Una cancha con partidos no se elimina (se desactiva): los partidos dependen de ella.
  app.delete("/api/admin/pichangas/venues/:id", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(matches).where(eq(matches.venueId, req.params.id));
      if (n > 0) return res.status(409).json({ message: `Tiene ${n} partido(s). Elimínalos primero o desactiva la cancha.` });
      const [deleted] = await db.delete(venues).where(eq(venues.id, req.params.id)).returning({ id: venues.id });
      if (!deleted) return res.status(404).json({ message: "Cancha no encontrada" });
      res.json({ ok: true });
    } catch (error) {
      console.error("[DELETE /api/admin/pichangas/venues/:id] error:", error);
      res.status(500).json({ message: "No se pudo eliminar la cancha" });
    }
  });

  // Jugadores con su actividad.
  app.get("/api/admin/pichangas/players", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const rows = await db
        .select({
          id: users.id, name: users.name, email: users.email, whatsapp: users.whatsapp, avatar: users.avatar, status: users.status, lastSeen: users.lastSeen, createdAt: users.createdAt,
          joined: sql<number>`count(${matchPlayers.id})::int`,
          organized: sql<number>`(select count(*)::int from ${matches} m where m.organizer_id = ${users.id})`,
          // Anfitrion: tiene activado su perfil de host (puede crear partidos).
          isHost: sql<boolean>`coalesce((select ph.is_host from player_profiles ph where ph.user_id = ${users.id}), false)`,
          birthDate: sql<string | null>`(select ph.birth_date::text from player_profiles ph where ph.user_id = ${users.id})`,
          alias: sql<string | null>`(select ph.alias from player_profiles ph where ph.user_id = ${users.id})`,
          gender: sql<string | null>`(select ph.gender from player_profiles ph where ph.user_id = ${users.id})`,
          region: sql<string | null>`(select ph.region from player_profiles ph where ph.user_id = ${users.id})`,
          province: sql<string | null>`(select ph.province from player_profiles ph where ph.user_id = ${users.id})`,
          district: sql<string | null>`(select ph.district from player_profiles ph where ph.user_id = ${users.id})`,
          bio: sql<string | null>`(select ph.bio from player_profiles ph where ph.user_id = ${users.id})`,
          // Posicion de juego del perfil ("portero" = guardameta).
          position: sql<string | null>`(select ph.position from player_profiles ph where ph.user_id = ${users.id})`,
        })
        .from(users)
        .leftJoin(matchPlayers, eq(matchPlayers.userId, users.id))
        .where(sql`${users.email} <> ${MAIN_ADMIN_EMAIL} and coalesce(${users.role}, '') not in ('admin', 'agent') and coalesce(${users.status}, '') <> 'deleted'`)
        .groupBy(users.id)
        // Las cuentas mas recientes primero.
        .orderBy(sql`${users.createdAt} desc nulls last`, asc(users.name))
        .limit(300);
      res.json(rows);
    } catch (error) {
      console.error("[GET /api/admin/pichangas/players] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los jugadores" });
    }
  });

  // Anfitriones: activar o quitar el perfil de host de un jugador.
  app.patch("/api/admin/pichangas/players/:id/host", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = z.object({ isHost: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
    try {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, req.params.id));
      if (!u) return res.status(404).json({ message: "Jugador no encontrado" });
      await db.execute(sql`insert into player_profiles (user_id, is_host, host_since) values (${u.id}, ${parsed.data.isHost}, case when ${parsed.data.isHost} then now() else null end) on conflict (user_id) do update set is_host = excluded.is_host, host_since = case when excluded.is_host then coalesce(player_profiles.host_since, now()) else player_profiles.host_since end`);
      res.json({ id: u.id, isHost: parsed.data.isHost });
    } catch (error) {
      console.error("[PATCH /api/admin/pichangas/players/:id/host] error:", error);
      res.status(500).json({ message: "No se pudo actualizar al anfitrión" });
    }
  });

  // Administradores: la cuenta principal y las cuentas con rol de agente.
  app.get("/api/admin/pichangas/admins", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    try {
      const rows = await db
        .select({ id: users.id, name: users.name, email: users.email, role: users.role, status: users.status, lastSeen: users.lastSeen })
        .from(users)
        .where(sql`${users.email} = ${MAIN_ADMIN_EMAIL} or ${users.role} in ('admin', 'agent')`)
        .orderBy(asc(users.name));
      res.json(rows);
    } catch (error) {
      console.error("[GET /api/admin/pichangas/admins] error:", error);
      res.status(500).json({ message: "No se pudieron cargar los administradores" });
    }
  });

  app.patch("/api/admin/pichangas/players/:id/status", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = z.object({ status: z.enum(ADMIN_SETTABLE_STATUSES) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Datos inválidos" });
    try {
      const [updated] = await db.update(users).set({ status: parsed.data.status }).where(eq(users.id, req.params.id)).returning({ id: users.id, status: users.status });
      if (!updated) return res.status(404).json({ message: "Jugador no encontrado" });
      // Al suspender una cuenta se deshacen sus inscripciones a partidos que aun no se juegan (sus cupos quedan libres).
      // Los partidos que organiza y su historial no se tocan.
      if (updated.status === "suspended") {
        await db.execute(sql`delete from match_players where user_id = ${updated.id} and match_id in (select id from matches where starts_at > now() and organizer_id <> ${updated.id})`);
      }
      res.json(updated);
    } catch (error) {
      console.error("[PATCH /api/admin/pichangas/players/:id/status] error:", error);
      res.status(500).json({ message: "No se pudo actualizar al jugador" });
    }
  });

  // Crear, editar y eliminar jugadores. Sin contrasena: la cuenta se activa despues por enlace.
  const playerSchema = z.object({
    name: z.string().trim().min(2).max(USER_NAME_MAX),
    email: z.string().trim().toLowerCase().email().max(EMAIL_MAX),
    // Solo numeros (un "+" inicial opcional): sin letras ni simbolos.
    whatsapp: z.string().trim().transform((v) => v.replace(/[\s().-]/g, "")).refine((v) => new RegExp(`^(\\+?\\d{${PHONE_DIGITS.min},${PHONE_DIGITS.max}})?$`).test(v), `El WhatsApp solo admite números (${PHONE_DIGITS.min} a ${PHONE_DIGITS.max} dígitos)`).optional().nullable().transform((v) => v || null),
  });
  // Perfil de jugador (mismos campos que el jugador edita en su perfil): edad, posicion y tipo de perfil (anfitrion).
  const profileSchema = z.object({
    ...playerProfileFields,
    position: z.enum(PLAYER_POSITIONS).nullable().optional(),
    isHost: z.boolean().optional(),
  });
  const saveProfile = async (userId: string, p: z.infer<typeof profileSchema>) => {
    const extra = { alias: p.alias, gender: p.gender, region: p.region, province: p.province, district: p.district, bio: p.bio };
    if (p.birthDate === undefined && p.position === undefined && p.isHost === undefined && Object.values(extra).every((v) => v === undefined)) return;
    const row = { userId, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v || null])), ...(p.birthDate !== undefined && { birthDate: p.birthDate }), ...(p.position !== undefined && { position: p.position }), ...(p.isHost !== undefined && { isHost: p.isHost }), updatedAt: new Date() };
    await db.insert(playerProfiles).values(row).onConflictDoUpdate({ target: playerProfiles.userId, set: row });
  };
  const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "23505";

  app.post("/api/admin/pichangas/players", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = playerSchema.safeParse(req.body);
    const profile = profileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
    if (!profile.success) return res.status(400).json({ message: profile.error.issues[0]?.message ?? "Datos inválidos", issues: profile.error.issues });
    try {
      const [created] = await db.insert(users).values({ ...parsed.data, status: "active" }).returning({ id: users.id });
      await saveProfile(created.id, profile.data);
      res.status(201).json(created);
    } catch (error) {
      if (isUniqueViolation(error)) return res.status(409).json({ message: "Ya existe una cuenta con ese correo" });
      console.error("[POST /api/admin/pichangas/players] error:", error);
      res.status(500).json({ message: "No se pudo crear al jugador" });
    }
  });

  app.patch("/api/admin/pichangas/players/:id", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    const parsed = playerSchema.safeParse(req.body);
    const profile = profileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Datos inválidos", issues: parsed.error.issues });
    if (!profile.success) return res.status(400).json({ message: profile.error.issues[0]?.message ?? "Datos inválidos", issues: profile.error.issues });
    try {
      const [updated] = await db.update(users).set(parsed.data).where(eq(users.id, req.params.id)).returning({ id: users.id });
      if (!updated) return res.status(404).json({ message: "Jugador no encontrado" });
      await saveProfile(updated.id, profile.data);
      res.json(updated);
    } catch (error) {
      if (isUniqueViolation(error)) return res.status(409).json({ message: "Ya existe una cuenta con ese correo" });
      console.error("[PATCH /api/admin/pichangas/players/:id] error:", error);
      res.status(500).json({ message: "No se pudo actualizar al jugador" });
    }
  });

  // Elimina la cuenta con sus inscripciones y partidos organizados (cascada). Si tiene datos de otras secciones de la app, la BD lo impide.
  app.delete("/api/admin/pichangas/players/:id", async (req, res) => {
    if (!requireAdminUser(req, res)) return;
    if (req.params.id === getAuthUser(req)!.id) return res.status(400).json({ message: "No puedes eliminar tu propia cuenta" });
    try {
      const [target] = await db.select({ email: users.email }).from(users).where(eq(users.id, req.params.id));
      if (!target) return res.status(404).json({ message: "Jugador no encontrado" });
      if (target.email === MAIN_ADMIN_EMAIL) return res.status(400).json({ message: "No se puede eliminar al administrador" });
      await db.delete(users).where(eq(users.id, req.params.id));
      res.json({ ok: true });
    } catch (error) {
      if ((error as { code?: string })?.code === "23503") return res.status(409).json({ message: "Esta cuenta tiene datos asociados. Suspéndela en su lugar." });
      console.error("[DELETE /api/admin/pichangas/players/:id] error:", error);
      res.status(500).json({ message: "No se pudo eliminar al jugador" });
    }
  });
}

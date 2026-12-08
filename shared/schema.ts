import { USER_STATUSES, type MatchStatus, type PlayerStatus, type ReceiptStatus, type UserStatus } from "./status";
import { DEFAULT_COUNTRY, DEFAULT_CURRENCY } from "./site";
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, date, numeric, integer, boolean, jsonb, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { MATCH_LIMITS, ALIAS_MAX, BIO_MAX, GEO_NAME_MAX, MATCH_COVERS_MAX, MATCH_DESCRIPTION_MAX, MATCH_MAPS_URL_MAX, PLAYER_AGE_MAX, PLAYER_AGE_MIN, RULE_LIMITS, VENUE_LIMITS } from "./limits";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  // Hash scrypt. NULL = sin contrasena local (cuenta de Google, o creada por el admin y aun sin activar). SIN valor por
  // defecto: antes era '123456' y 138 de 190 cuentas la tenian (migrations/024). Se define con un enlace de activacion.
  password: text("password"),
  university: text("university"),
  avatar: text("avatar"),
  rating: numeric("rating", { precision: 3, scale: 2 }).default("0.00"),
  tasksPublished: integer("tasks_published").default(0),
  tasksCompleted: integer("tasks_completed").default(0),
  whatsapp: text("whatsapp"),
  country: text("country").default(DEFAULT_COUNTRY), // Country code for currency detection
  currency: text("currency").default(DEFAULT_CURRENCY), // ISO currency code derived from country
  lastSeen: timestamp("last_seen").defaultNow(), // Track user last activity
  status: text("status").$type<UserStatus>().default("active"),
  role: text("role"), // null = normal user, 'agent' = tutor agent
  agentPermissions: text("agent_permissions").array().default([]), // permissions for agent role: 'view_tasks', 'view_tutors', 'add_tutors'
  createdAt: timestamp("created_at").defaultNow(),
  // Registration tracking
  registrationDevice: text("registration_device"), // mobile, desktop, tablet
  registrationBrowser: text("registration_browser"), // Chrome, Safari, Firefox, etc.
  registrationOS: text("registration_os"), // iOS, Android, Windows, macOS
  registrationIP: text("registration_ip"), // IP address at registration
  registrationCity: text("registration_city"), // City from IP geolocation
  registrationCountry: text("registration_country"), // Country from IP geolocation
  supabaseUid: text("supabase_uid"), // Supabase Auth UID for fast deletion
  // Token de activacion (definir o restablecer contrasena por correo): solo el SHA-256, de un solo uso, vence en 24 h.
  activationTokenHash: text("activation_token_hash"),
  activationTokenExpires: timestamp("activation_token_expires"),
});

// Extended User type with userType for frontend usage
export type UserWithType = typeof users.$inferSelect & {
  userType: "student" | "tutor" | "admin" | "agent";
};

// Insert schemas
export const insertUserSchema = createInsertSchema(users, { status: z.enum(USER_STATUSES).nullable().optional() }).omit({
  id: true,
  createdAt: true,
});

// Registro de errores del servidor (panel de admin > Errores). Lo llena server/middleware/error-logger.ts;
// la ruta se guarda SIN query string y el mensaje/stack pasan por redact() (correos, tokens, telefonos). Ver migrations/023.
export const ERROR_LOG_LEVELS = ["error", "warning", "critical"] as const;
export const errorLogs = pgTable("error_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  level: text("level").notNull().default("error"), // "error" | "warning" | "critical"
  message: text("message").notNull(),
  stack: text("stack"),
  route: varchar("route"),
  method: varchar("method"),
  status: text("status").notNull().default("pending"), // "pending" | "resolved"
  resolvedAt: timestamp("resolved_at"),
  resolvedBy: varchar("resolved_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertErrorLogSchema = createInsertSchema(errorLogs).omit({
  id: true,
  createdAt: true,
  resolvedAt: true,
  resolvedBy: true,
});

// Auditoria del super admin y de la impersonacion (ver migrations/025 y server/superadmin.ts).
export const SUPERADMIN_AUDIT_ACTIONS = ["impersonate_start", "impersonate_end", "request", "read"] as const;

export const superadminAuditLog = pgTable("superadmin_audit_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  actorId: varchar("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(), // SUPERADMIN_AUDIT_ACTIONS
  targetUserId: varchar("target_user_id").references(() => users.id, { onDelete: "set null" }),
  detail: jsonb("detail"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Sistema de control de IDs para administración
export const systemIds = pgTable("system_ids", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  entityType: text("entity_type").notNull(), // 'user', 'task', 'tutor', 'candidate'
  entityId: varchar("entity_id").notNull(),
  systemCode: text("system_code").notNull(), // Código único del sistema (USR-001, TSK-001, etc.)
  displayName: text("display_name"), // Nombre visible para admins
  status: text("status").default("active"), // active, deleted, archived
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSystemIdSchema = createInsertSchema(systemIds).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Tabla de países disponibles
export const countries = pgTable("countries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  code: varchar("code", { length: 3 }).notNull().unique(), // PE, MX, CO, etc.
  name: text("name").notNull(), // Perú, México, Colombia
  flag: text("flag"), // Emoji flag 🇵🇪
  phoneCode: text("phone_code"), // Country phone code: +51, +52, +1, etc.
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertCountrySchema = createInsertSchema(countries).omit({
  id: true,
  createdAt: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type ErrorLogLevel = (typeof ERROR_LOG_LEVELS)[number];
export type ErrorLog = typeof errorLogs.$inferSelect;
export type InsertErrorLog = z.infer<typeof insertErrorLogSchema>;
export type SystemId = typeof systemIds.$inferSelect;
export type InsertSystemId = z.infer<typeof insertSystemIdSchema>;
export type Country = typeof countries.$inferSelect;
export type InsertCountry = z.infer<typeof insertCountrySchema>;

// Push notification subscriptions
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(), // Public key for encryption
  auth: text("auth").notNull(), // Auth secret
  userAgent: text("user_agent"), // Device info
  createdAt: timestamp("created_at").defaultNow(),
  lastUsed: timestamp("last_used").defaultNow(),
});

export const insertPushSubscriptionSchema = createInsertSchema(pushSubscriptions).omit({
  id: true,
  createdAt: true,
  lastUsed: true,
});

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type InsertPushSubscription = z.infer<typeof insertPushSubscriptionSchema>;

// Tokens de push nativo (FCM / APNs) de la app Capacitor. Un token pertenece a un solo usuario (UNIQUE).
export const nativePushTokens = pgTable("native_push_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull(),
  platform: text("platform").notNull(), // 'ios' | 'android' (CHECK en la migracion 020)
  appVersion: text("app_version"),
  createdAt: timestamp("created_at").defaultNow(),
  lastUsed: timestamp("last_used").defaultNow(),
}, (table) => ({
  tokenUnique: uniqueIndex("native_push_tokens_token_unique").on(table.token),
}));

export const insertNativePushTokenSchema = z.object({
  token: z.string().trim().min(1).max(4096),
  platform: z.enum(["ios", "android"]),
  appVersion: z.string().trim().max(32).optional(),
});

export type NativePushToken = typeof nativePushTokens.$inferSelect;
export type InsertNativePushToken = z.infer<typeof insertNativePushTokenSchema> & { userId: string };

// Bank accounts per country for payment
export const bankAccounts = pgTable("bank_accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  countryCode: text("country_code").notNull(), // PE, MX, CO, etc.
  bankName: text("bank_name").notNull(), // e.g., "BCP", "Interbank", "BBVA"
  accountHolder: text("account_holder").notNull(), // Titular de la cuenta
  accountNumber: text("account_number").notNull(), // Número de cuenta
  accountType: text("account_type").notNull(), // "ahorro", "corriente", "cci"
  currency: text("currency").notNull().default(DEFAULT_CURRENCY), // PEN, MXN, USD
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertBankAccountSchema = createInsertSchema(bankAccounts).omit({
  id: true,
  createdAt: true,
});

export type BankAccount = typeof bankAccounts.$inferSelect;
export type InsertBankAccount = z.infer<typeof insertBankAccountSchema>;

export const activityLogs = pgTable("activity_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  action: text("action").notNull(),
  detail: text("detail"),
  metadata: text("metadata"),
  ipAddress: text("ip_address"),
  device: text("device"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertActivityLogSchema = createInsertSchema(activityLogs).omit({
  id: true,
  createdAt: true,
});

export type ActivityLog = typeof activityLogs.$inferSelect;
export type InsertActivityLog = z.infer<typeof insertActivityLogSchema>;

// Contact filter rules — blacklist (trigger alert) and whitelist (never alert)
export const contactFilterRules = pgTable("contact_filter_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type").notNull(), // "blacklist" | "whitelist"
  value: text("value").notNull(),
  description: text("description"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertContactFilterRuleSchema = createInsertSchema(contactFilterRules).omit({
  id: true,
  createdAt: true,
});

export type ContactFilterRule = typeof contactFilterRules.$inferSelect;
export type InsertContactFilterRule = z.infer<typeof insertContactFilterRuleSchema>;

// ───────────────────────── Pichangas Perú ─────────────────────────

export const VENUE_SURFACES = ["grass_sintetico", "grass_natural", "loza", "futsal"] as const;
export const MATCH_FORMATS = ["futbol_5", "futbol_6", "futbol_7", "futbol_8", "futbol_11"] as const;
export const MATCH_LEVELS = ["recreativo", "intermedio", "competitivo"] as const;
// Sexo del jugador (opcional).
export const PLAYER_GENDERS = ["hombre", "mujer", "otro"] as const;
export const PLAYER_POSITIONS = ["portero", "defensa", "mediocampista", "delantero"] as const;
export { PLAYER_AGE_MAX, PLAYER_AGE_MIN };

/** Fecha de nacimiento "YYYY-MM-DD" valida y dentro del rango de edad (+-1 dia: la zona horaria del navegador puede diferir de UTC). */
export function isBirthDateInRange(v: string): boolean {
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  const min = new Date(Date.UTC(now.getUTCFullYear() - PLAYER_AGE_MAX, now.getUTCMonth(), now.getUTCDate() - 1));
  const max = new Date(Date.UTC(now.getUTCFullYear() - PLAYER_AGE_MIN, now.getUTCMonth(), now.getUTCDate() + 1));
  return d >= min && d <= max;
}

/** Campos del perfil de jugador que valida igual el jugador (PUT /api/player/profile) y el administrador. */
export const playerProfileFields = {
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de nacimiento no válida")
    .refine(isBirthDateInRange, `La edad debe estar entre ${PLAYER_AGE_MIN} y ${PLAYER_AGE_MAX} años`).nullable().optional(),
  alias: z.string().trim().max(ALIAS_MAX).nullable().optional(),
  gender: z.enum(PLAYER_GENDERS).nullable().optional(),
  region: z.string().trim().max(GEO_NAME_MAX).nullable().optional(),
  province: z.string().trim().max(GEO_NAME_MAX).nullable().optional(),
  district: z.string().trim().max(GEO_NAME_MAX).nullable().optional(),
  bio: z.string().trim().max(BIO_MAX).nullable().optional(),
};

// Perfil de jugador de pichangas (edad y posicion). Tabla propia: la de usuarios la comparten otras apps.
export const playerProfiles = pgTable("player_profiles", {
  userId: varchar("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  age: integer("age"), // en desuso: se reemplazo por birth_date (la edad cambia cada ano)
  birthDate: date("birth_date"), // "YYYY-MM-DD"
  position: text("position"), // PLAYER_POSITIONS
  // Datos personales opcionales del perfil de jugador.
  alias: text("alias"),
  gender: text("gender"), // PLAYER_GENDERS
  region: text("region"),
  province: text("province"),
  district: text("district"),
  bio: text("bio"),
  // Perfil de host: puede crear y organizar partidos.
  isHost: boolean("is_host").notNull().default(false),
  // Perfil de anfitrion (distinto del de jugador): presentacion publica y desde cuando organiza.
  hostBio: text("host_bio"),
  hostSince: timestamp("host_since"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const MATCH_GENDERS = ["mixto", "varones", "mujeres"] as const;

// Cancha (local donde se juega).
export const venues = pgTable("venues", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  district: text("district").notNull(), // Distrito (Miraflores, SJL, Surco...)
  city: text("city").notNull().default("Lima"),
  address: text("address"),
  latitude: numeric("latitude", { precision: 9, scale: 6 }),
  longitude: numeric("longitude", { precision: 9, scale: 6 }),
  surface: text("surface").notNull().default("grass_sintetico"),
  pricePerHour: numeric("price_per_hour", { precision: 10, scale: 2 }), // S/ por hora de cancha completa
  phone: text("phone"),
  photos: text("photos").array().default([]),
  isActive: boolean("is_active").default(true),
  createdBy: varchar("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
});

// Pichanga (partido convocado por un organizador).
export const matches = pgTable("matches", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizerId: varchar("organizer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  venueId: varchar("venue_id").notNull().references(() => venues.id),
  title: text("title").notNull(),
  description: text("description"),
  startsAt: timestamp("starts_at").notNull(),
  durationMinutes: integer("duration_minutes").notNull().default(60),
  format: text("format").notNull().default("futbol_7"),
  level: text("level").notNull().default("recreativo"),
  gender: text("gender").notNull().default("mixto"),
  maxPlayers: integer("max_players").notNull(),
  pricePerPlayer: numeric("price_per_player", { precision: 10, scale: 2 }).notNull().default("0.00"),
  currency: text("currency").notNull().default(DEFAULT_CURRENCY),
  status: text("status").$type<MatchStatus>().notNull().default("open"),
  // Portadas del partido (URLs, la primera es la principal). Vacio = se usan las fotos de la cancha.
  photos: text("photos").array(),
  // Enlace de Google Maps propio del partido ("Como llegar"); NULL = se usa el de la cancha.
  mapsUrl: text("maps_url"),
  // Veces que se abrio la pagina del partido (una por pestana; no cuenta al equipo interno). Se muestra en el panel.
  viewCount: integer("view_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// Jugadores anotados. Un usuario solo puede estar una vez por partido.
export const matchPlayers = pgTable("match_players", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  matchId: varchar("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text("status").$type<PlayerStatus>().notNull().default("confirmed"),
  paid: boolean("paid").default(false),
  guestNames: text("guest_names").array().notNull().default(sql`'{}'::text[]`), // nombre de cada acompañante (mismo orden); vacio = sin nombre
  guests: integer("guests").notNull().default(0), // acompañantes que esta persona inscribe (cada uno ocupa un cupo y paga cuota)
  joinedAt: timestamp("joined_at").defaultNow(),
  // Cuando el cupo paso a confirmado sin pagar: desde ahi corre la reserva de 10 min. NULL = fila anterior a las reservas (no vence).
  confirmedAt: timestamp("confirmed_at"),
  // Pago manual: comprobante subido por el jugador. receiptStatus: pending (espera al administrador) | rejected. Aprobado = paid true.
  receiptUrl: text("receipt_url"),
  receiptStatus: text("receipt_status").$type<ReceiptStatus>(),
  receiptAt: timestamp("receipt_at"),
  // Compra adicional: cupos extra (incluidos en `guests`) que aun no se pagan. 0 = todo pagado.
  pendingSeats: integer("pending_seats").notNull().default(0),
  /** Entradas que cubre el comprobante enviado (NULL = todas las de la reserva). */
  receiptSeats: integer("receipt_seats"),
}, (table) => ({
  unqMatchUser: uniqueIndex("match_players_match_user_unique").on(table.matchId, table.userId),
}));

// Chats ABIERTOS (cualquier jugador con sesion): el chat general (match_id NULL) y las preguntas al organizador de cada partido.
// El chat del equipo (match_messages) sigue siendo solo para quienes tienen cupo.
export const openMessages = pgTable("open_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  matchId: varchar("match_id").references(() => matches.id, { onDelete: "cascade" }), // NULL = chat general
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  matchCreatedIdx: index("open_messages_match_created_idx").on(table.matchId, table.createdAt),
}));

// Chat de grupo de un partido ("Camerino & Coordinacion"): solo lo leen y escriben los anotados y el organizador.
export const matchMessages = pgTable("match_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  matchId: varchar("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  matchCreatedIdx: index("match_messages_match_created_idx").on(table.matchId, table.createdAt),
}));

export const insertVenueSchema = createInsertSchema(venues, {
  name: z.string().trim().min(VENUE_LIMITS.name.min).max(VENUE_LIMITS.name.max),
  district: z.string().trim().min(VENUE_LIMITS.district.min).max(VENUE_LIMITS.district.max),
  city: z.string().trim().min(VENUE_LIMITS.city.min).max(VENUE_LIMITS.city.max).optional(),
  address: z.string().trim().max(VENUE_LIMITS.address.max).nullable().optional(),
  phone: z.string().trim().max(VENUE_LIMITS.phone.max).nullable().optional(),
  surface: z.enum(VENUE_SURFACES),
}).omit({ id: true, createdAt: true, createdBy: true, isActive: true }).extend({
  // Solo el panel de administracion lo envia (activa o en revision); sin valor, se conserva / se crea activa.
  isActive: z.boolean().optional(),
  pricePerHour: z.coerce.number().min(VENUE_LIMITS.pricePerHour.min).max(VENUE_LIMITS.pricePerHour.max).optional().nullable().transform((v) => (v == null ? null : String(v))),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable().transform((v) => (v == null ? null : String(v))),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable().transform((v) => (v == null ? null : String(v))),
});

// Reglas del encuentro (se muestran en el detalle y en el pase de todos los partidos). Las edita el admin.
// `description` admite el marcador {hora}: se reemplaza por la hora de inicio de cada partido.
export const RULE_ICONS = ["clock", "footwear", "shield", "info"] as const;
export const pichangaRules = pgTable("pichanga_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull().default("shield"),
  position: integer("position").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertRuleSchema = z.object({
  title: z.string().trim().min(RULE_LIMITS.title.min).max(RULE_LIMITS.title.max),
  description: z.string().trim().min(RULE_LIMITS.description.min).max(RULE_LIMITS.description.max),
  icon: z.enum(RULE_ICONS),
  isActive: z.boolean().default(true),
});

export const insertMatchSchema = z.object({
  venueId: z.string().min(1),
  title: z.string().trim().min(MATCH_LIMITS.title.min).max(MATCH_LIMITS.title.max),
  description: z.string().trim().max(MATCH_DESCRIPTION_MAX).optional().nullable(),
  mapsUrl: z.string().trim().max(MATCH_MAPS_URL_MAX).regex(/^https?:\/\/\S+$/i, "Enlace no válido").optional().nullable(),
  startsAt: z.coerce.date().refine((d) => d.getTime() > Date.now(), "La fecha debe ser futura"),
  durationMinutes: z.coerce.number().int().min(MATCH_LIMITS.durationMinutes.min).max(MATCH_LIMITS.durationMinutes.max).default(60),
  format: z.enum(MATCH_FORMATS),
  level: z.enum(MATCH_LEVELS),
  gender: z.enum(MATCH_GENDERS),
  maxPlayers: z.coerce.number().int().min(MATCH_LIMITS.maxPlayers.min).max(MATCH_LIMITS.maxPlayers.max),
  pricePerPlayer: z.coerce.number().min(MATCH_LIMITS.pricePerPlayer.min).max(MATCH_LIMITS.pricePerPlayer.max),
  // Portadas subidas desde el panel (rutas /uploads/... o /objects/...).
  photos: z.array(z.string().trim().max(300).regex(/^(\/uploads\/|\/objects\/|\/venues\/|https:\/\/)/, "Foto no válida")).max(MATCH_COVERS_MAX).optional(),
});

export type Venue = typeof venues.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type MatchPlayer = typeof matchPlayers.$inferSelect;
export type MatchMessage = typeof matchMessages.$inferSelect;

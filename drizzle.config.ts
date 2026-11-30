import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  // Las tablas del antiguo modulo de tutorias (tasks, candidates, tutors, favorites, reviews, chat_threads,
  // chat_messages, universities, careers, etc.) siguen en la base de datos a proposito, pero ya no estan en
  // shared/schema.ts. Este filtro limita drizzle-kit a las tablas vigentes, para que `drizzle-kit push`
  // NUNCA las elimine por no verlas en el esquema. Al agregar una tabla nueva, anadela aqui.
  tablesFilter: [
    "users",
    "error_logs",
    "superadmin_audit_log",
    "system_ids",
    "countries",
    "push_subscriptions",
    "native_push_tokens",
    "bank_accounts",
    "activity_logs",
    "contact_filter_rules",
    "player_profiles",
    "venues",
    "matches",
    "match_players",
    "open_messages",
    "match_messages",
    "pichanga_rules",
  ],
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});

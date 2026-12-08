-- Contador de vistas de la pagina del partido. Aditiva e idempotente.
ALTER TABLE matches ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0;

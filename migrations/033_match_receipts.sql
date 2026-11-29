-- Pago manual de cupos: el jugador sube un comprobante y el administrador lo aprueba o rechaza. Aditiva e idempotente.
-- Uso local: npx tsx --env-file=.env scripts/run-sql-file.ts migrations/033_match_receipts.sql
ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_url text;
ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_status text; -- pending | rejected (aprobado = paid true)
ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_at timestamp;
CREATE INDEX IF NOT EXISTS match_players_receipt_idx ON match_players (receipt_status) WHERE receipt_status IS NOT NULL;

-- Compra adicional de cupos (como el cine): quien ya pago puede comprar mas. pending_seats = cupos extra aun sin pagar. Aditiva e idempotente.
-- Uso local: npx tsx --env-file=.env scripts/run-sql-file.ts migrations/034_match_pending_seats.sql
ALTER TABLE match_players ADD COLUMN IF NOT EXISTS pending_seats integer NOT NULL DEFAULT 0;

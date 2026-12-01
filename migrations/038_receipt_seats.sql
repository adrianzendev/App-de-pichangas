-- Entradas que cubre el comprobante enviado (compra de entradas extra mientras el pago esta en verificacion).
-- Aditiva e idempotente: la columna admite NULL; sin valor, el comprobante cubre todas las entradas de la reserva.
ALTER TABLE match_players ADD COLUMN IF NOT EXISTS receipt_seats integer;

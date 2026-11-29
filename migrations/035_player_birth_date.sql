-- Perfil del jugador: fecha de nacimiento (dia, mes y ano) en lugar de la edad, que queda desactualizada cada ano.
-- Aditiva e idempotente; la columna age queda en desuso.
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS birth_date date;

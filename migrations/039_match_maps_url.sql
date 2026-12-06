-- Enlace de Google Maps propio del partido ("Como llegar"). Aditiva e idempotente: NULL = se usa el de la cancha.
ALTER TABLE matches ADD COLUMN IF NOT EXISTS maps_url text;

-- Perfil de jugador: alias, sexo, region, provincia, distrito y bio. Aditiva e idempotente.
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS alias text;
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS region text;
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS province text;
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS bio text;

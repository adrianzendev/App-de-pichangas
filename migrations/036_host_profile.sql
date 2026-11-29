-- Perfil de anfitrion: presentacion y fecha desde la que es anfitrion. Aditiva e idempotente.
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS host_bio text;
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS host_since timestamp;
UPDATE player_profiles SET host_since = coalesce(updated_at, now()) WHERE is_host = true AND host_since IS NULL;

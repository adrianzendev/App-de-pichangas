// Limites que usan a la vez el formulario (cliente) y la validacion (servidor): una sola fuente.

export const MATCH_LIMITS = {
  durationMinutes: { min: 30, max: 240 },
  maxPlayers: { min: 4, max: 30 },
  pricePerPlayer: { min: 0, max: 500 },
  title: { min: 3, max: 100 },
} as const;

export const ALIAS_MAX = 40;
export const BIO_MAX = 500;
export const MESSAGE_MAX = 500;
export const MATCH_DESCRIPTION_MAX = 2000;
/** Portadas por partido. */
export const MATCH_COVERS_MAX = 6;
/** Entradas por persona (la suya mas sus acompañantes). */
export const SEATS_PER_PERSON_MAX = 6;
export const GUESTS_MAX = SEATS_PER_PERSON_MAX - 1;
export const GUEST_NAME_MAX = 60;

export const USER_NAME_MAX = 100;
export const EMAIL_MAX = 254;
/** Digitos de un telefono, contando el prefijo del pais. */
export const PHONE_DIGITS = { min: 6, max: 15 } as const;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 200;
export const PLAYER_AGE_MIN = 10;
export const PLAYER_AGE_MAX = 80;
/** Region, provincia y distrito. */
export const GEO_NAME_MAX = 80;

export const VENUE_LIMITS = {
  name: { min: 3, max: 120 },
  district: { min: 2, max: GEO_NAME_MAX },
  city: { min: 2, max: GEO_NAME_MAX },
  address: { max: 600 }, // cabe un enlace de Google Maps completo (suelen pasar de 250 caracteres)
  phone: { max: 20 },
  pricePerHour: { min: 0, max: 5000 },
} as const;
/** Enlace de Google Maps propio de un partido. */
export const MATCH_MAPS_URL_MAX = 600;
export const RULE_LIMITS = {
  title: { min: 3, max: 80 },
  description: { min: 3, max: 300 },
} as const;

/** Tope por imagen subida: queda bajo el limite de cuerpo de las funciones de Vercel (4.5 MB). */
export const UPLOAD_MAX_MB = 4;
export const UPLOAD_MAX_BYTES = UPLOAD_MAX_MB * 1024 * 1024;
/** Tope del archivo original: el cliente lo reduce hasta UPLOAD_MAX_BYTES (client/src/lib/image-upload.ts). */
export const IMAGE_SOURCE_MAX_MB = 20;
export const IMAGE_SOURCE_MAX_BYTES = IMAGE_SOURCE_MAX_MB * 1024 * 1024;
export const IMAGE_MIME_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(",");

/** Minutos que se reserva un cupo sin pagar. */
export const HOLD_MINUTES = 10;

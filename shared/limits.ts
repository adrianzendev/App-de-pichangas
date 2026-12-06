// Limites que usan a la vez el formulario (cliente) y la validacion (servidor): una sola fuente.

export const MATCH_LIMITS = {
  durationMinutes: { min: 30, max: 240 },
  maxPlayers: { min: 4, max: 30 },
  pricePerPlayer: { min: 0, max: 500 },
} as const;

export const ALIAS_MAX = 40;
export const BIO_MAX = 500;
export const MESSAGE_MAX = 500;
/** Tope del formulario de partido (el esquema del servidor admite mas, por descripciones ya guardadas). */
export const MATCH_DESCRIPTION_MAX = 500;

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

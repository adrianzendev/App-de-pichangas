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

/** Minutos que se reserva un cupo sin pagar. */
export const HOLD_MINUTES = 10;

// Valores de las columnas de estado. El esquema las tipa con estas uniones: un literal mal escrito no compila.
export const MATCH_STATUSES = ["open", "full", "cancelled", "finished"] as const;
export const PLAYER_STATUSES = ["confirmed", "waitlist"] as const;
/** Comprobante: pending (espera al administrador) | rejected. Aprobado = paid true. */
export const RECEIPT_STATUSES = ["pending", "rejected"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

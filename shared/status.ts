// Valores de las columnas de estado. El esquema las tipa con estas uniones: un literal mal escrito no compila.
export const USER_STATUSES = ["active", "paused", "suspended", "deleted"] as const;
/** Estados que el administrador puede poner a mano. */
export const ADMIN_SETTABLE_STATUSES = ["active", "suspended"] as const;
export const MATCH_STATUSES = ["open", "full", "cancelled", "finished"] as const;
export const PLAYER_STATUSES = ["confirmed", "waitlist"] as const;
/** Comprobante: pending (espera al administrador) | rejected. Aprobado = paid true. */
export const RECEIPT_STATUSES = ["pending", "rejected"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
export type AdminSettableStatus = (typeof ADMIN_SETTABLE_STATUSES)[number];
export type MatchStatus = (typeof MATCH_STATUSES)[number];
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/** Solo una cuenta activa puede reservar, crear partidos o escribir. Sin estado (filas antiguas) cuenta como activa. */
export const isAccountActive = (status: UserStatus | null | undefined): boolean => !status || status === "active";

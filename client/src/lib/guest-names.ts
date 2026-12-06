// Nombres de los acompañantes de una inscripcion. Son opcionales: se agregan desde el pase y se guardan en el servidor.
import { GUEST_NAME_MAX } from "@shared/limits";
export { GUEST_NAME_MAX };

/** Nombres limpios y con el largo maximo; vacio = sin nombre. */
export const cleanGuestNames = (names: string[]) => names.map((n) => n.trim().slice(0, GUEST_NAME_MAX));

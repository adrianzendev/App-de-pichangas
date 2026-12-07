// Clases compartidas de TODOS los controles (botones, chips, campos). Una sola fuente: las primitivas de components/ui las
// importan de aqui y ninguna pantalla repite estas cadenas a mano.

/** Foco de botones, chips, pestanas y enlaces: anillo negro con separacion (no se confunde con un fondo `bg-pitch`). */
export const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch focus-visible:ring-offset-2 focus-visible:ring-offset-night";

/** Efecto al presionar un control tocable (botones, chips, filas). */
export const PRESS = "active:scale-press";

/** Texto que hace de placeholder en un boton o caja que imita un campo: mismo tamano y color que el placeholder de los campos. */
export const FIELD_PLACEHOLDER = "text-base text-placeholder";

/** Campo completo: borde de 2px (1px de borde + 1px de anillo interior), asi el campo no cambia de tamano. Pasarlo por cn. */
export const FIELD_COMPLETE = "border-primary-600 ring-1 ring-inset ring-primary-600 focus-visible:ring-1 focus-visible:ring-primary-600";

/** Campo con error: borde rojo de 2px, con la misma tecnica que FIELD_COMPLETE. Pasarlo por cn. */
export const FIELD_ERROR = "border-error ring-1 ring-inset ring-error focus-visible:border-error focus-visible:ring-1 focus-visible:ring-error aria-[invalid=true]:focus-visible:ring-1 aria-[invalid=true]:focus-visible:ring-error";

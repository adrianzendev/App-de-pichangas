// Formatos de fecha de la app (locale es-PE). ÚNICA fuente de la zona horaria de Lima: no declarar otra constante.

export const LIMA_TZ = "America/Lima";

type DateInput = Date | string | number;

// Los partidos se programan en hora de Lima (UTC-5, sin horario de verano), sin importar la zona del navegador.
const LIMA_UTC_OFFSET = "-05:00";

/** "YYYY-MM-DDTHH:mm" de pared en Lima para un instante. */
export function isoToLimaInput(iso: DateInput): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: LIMA_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Instante ISO de una hora de pared de Lima ("YYYY-MM-DDTHH:mm"). */
export const limaInputToIso = (value: string) => new Date(`${value}:00${LIMA_UTC_OFFSET}`).toISOString();

/** "Ahora" como fecha de pared de Lima: sus getters locales dan la hora de Lima. Solo para el selector, no es un instante real. */
export const nowLimaWall = (now: Date = new Date()) => new Date(isoToLimaInput(now));

const toDate = (d: DateInput) => (d instanceof Date ? d : new Date(d));

/** Parte suelta de una fecha en español y hora de Lima (dia de la semana, mes largo...). */
export const fmtLima = (d: DateInput, options: Intl.DateTimeFormatOptions) => toDate(d).toLocaleDateString("es-PE", { timeZone: LIMA_TZ, ...options });

// Propios (no Intl): el locale es-PE devuelve el mes corto con guion ("17-jun.").
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// Dia, mes (0-11) y anio de una fecha en la zona horaria dada (por defecto la del dispositivo).
function dateParts(d: Date, timeZone?: string): { day: number; month: number; year: number } {
  const parts = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "numeric", year: "numeric", timeZone }).formatToParts(d);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { day: get("day"), month: get("month") - 1, year: get("year") };
}

// "12 mar" (este anio) | "12 mar 2025" (otro anio). Con espacio, sin guion ni punto.
export function fmtDateShort(d: DateInput, timeZone?: string): string {
  const date = toDate(d);
  const { day, month, year } = dateParts(date, timeZone);
  const label = `${day} ${MONTHS_SHORT[month]}`;
  return year === dateParts(new Date(), timeZone).year ? label : `${label} ${year}`;
}

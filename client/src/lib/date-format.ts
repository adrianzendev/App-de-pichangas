// Formatos de fecha de la app (locale es-PE). ÚNICA fuente de la zona horaria de Lima: no declarar otra constante.

export const LIMA_TZ = "America/Lima";

type DateInput = Date | string | number;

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

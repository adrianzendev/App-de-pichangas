import { cn } from "@/lib/utils";
import { dayLabel, priceLabel, timeRange12, type MatchSummary } from "@/lib/pichangas";

type MatchTimes = Pick<MatchSummary, "startsAt" | "durationMinutes">;

/**
 * Cuando se juega: "HOY 1:00 PM - 2:00 PM". Una sola fuente para tarjeta, chat y entrada.
 * `strong` (tarjeta) pone el dia en mayusculas y negrita, sin punto separador (solo el espacio del gap); sin `strong` es un
 * texto corrido (dia y hora separados por un espacio) que hereda el estilo del padre.
 */
export function MatchWhen({ match, strong, className }: { match: MatchTimes; strong?: boolean; className?: string }) {
  const range = timeRange12(match.startsAt, match.durationMinutes);
  if (!strong) return <span className={className}>{dayLabel(match.startsAt)} {range}</span>;
  return (
    <p className={cn("inline-flex max-w-full items-center gap-2 text-label font-bold uppercase text-night-text", className)}>
      {dayLabel(match.startsAt)}
      <span className="truncate font-bold normal-case">{range}</span>
    </p>
  );
}

/** Cuota por jugador ("S/ 9"). */
export function MatchPrice({ match, className }: { match: Pick<MatchSummary, "pricePerPlayer">; className?: string }) {
  return <p className={cn("shrink-0 text-subheading font-bold text-night-text", className)}>{priceLabel(match.pricePerPlayer)}</p>;
}

/** Entradas ocupadas / total ("3/14"). Sin la palabra visible; el lector de pantalla la lee como "Entradas 3 de 14". */
export function SeatCount({ match, className }: { match: Pick<MatchSummary, "confirmedCount" | "maxPlayers">; className?: string }) {
  return (
    <p className={cn("text-label font-bold text-night-text", className)}>
      <span className="sr-only">Entradas </span>
      {match.confirmedCount}/{match.maxPlayers}
    </p>
  );
}

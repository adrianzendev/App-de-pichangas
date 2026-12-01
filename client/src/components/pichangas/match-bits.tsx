import { cn } from "@/lib/utils";
import { dayLabel, priceLabel, timeRange12, type MatchSummary } from "@/lib/pichangas";

type MatchTimes = Pick<MatchSummary, "startsAt" | "durationMinutes">;

/**
 * Cuando se juega: "Hoy 1:00 PM - 2:00 PM" o "Viernes 4 1:00 PM - 2:00 PM". Una sola fuente para tarjeta, chat y entrada: texto corrido (dia y hora
 * separados por un espacio) que hereda el estilo del padre.
 */
export function MatchWhen({ match, className }: { match: MatchTimes; className?: string }) {
  return <span className={className}>{dayLabel(match.startsAt, new Date(), true)} {timeRange12(match.startsAt, match.durationMinutes)}</span>;
}

/** Cuota por jugador ("S/ 9"). */
export function MatchPrice({ match, className }: { match: Pick<MatchSummary, "pricePerPlayer">; className?: string }) {
  return <p className={cn("shrink-0 text-subheading font-bold text-night-text", className)}>{priceLabel(match.pricePerPlayer)}</p>;
}

/** Entradas ocupadas / total ("3/14"). Sin la palabra visible; el lector de pantalla la lee como "Entradas 3 de 14". */
export function SeatCount({ match, className }: { match: Pick<MatchSummary, "confirmedCount" | "maxPlayers">; className?: string }) {
  return (
    <p className={cn("text-label text-night-muted", className)}>
      <span className="sr-only">Entradas </span>
      {match.confirmedCount}/{match.maxPlayers}
    </p>
  );
}

import { cn } from "@/lib/utils";
import { dayLabel, priceLabel, timeRange12, type MatchSummary } from "@/lib/pichangas";

type MatchTimes = Pick<MatchSummary, "startsAt" | "durationMinutes">;

/**
 * Cuando se juega: "HOY · 1:00 PM - 2:00 PM". Una sola fuente para tarjeta, chat y entrada.
 * `strong` (tarjeta) pone el dia en mayusculas y negrita; sin `strong` es un texto corrido que hereda el estilo del padre.
 */
export function MatchWhen({ match, strong, className }: { match: MatchTimes; strong?: boolean; className?: string }) {
  const range = timeRange12(match.startsAt, match.durationMinutes);
  if (!strong) return <span className={className}>{dayLabel(match.startsAt)} · {range}</span>;
  return (
    <p className={cn("inline-flex max-w-full items-center gap-2 text-label font-extrabold uppercase text-night-text", className)}>
      {dayLabel(match.startsAt)}
      <span className="truncate font-bold normal-case">· {range}</span>
    </p>
  );
}

/** Cuota por jugador ("S/ 9"). */
export function MatchPrice({ match, className }: { match: Pick<MatchSummary, "pricePerPlayer">; className?: string }) {
  return <p className={cn("shrink-0 text-subheading font-extrabold text-night-text", className)}>{priceLabel(match.pricePerPlayer)}</p>;
}

/** Entradas ocupadas / total. `corner` = caja amarilla pegada a la esquina de la foto; `inline` = "Entradas 3/14" en una linea. */
export function SeatCount({ match, variant, className }: { match: Pick<MatchSummary, "confirmedCount" | "maxPlayers">; variant: "corner" | "inline"; className?: string }) {
  const count = `${match.confirmedCount}/${match.maxPlayers}`;
  if (variant === "inline") {
    return <p className={cn("text-label", className)}><span className="text-night-muted">Entradas </span><span className="font-bold text-night-text">{count}</span></p>;
  }
  return (
    <div className={cn("pointer-events-none absolute right-0 top-0 rounded-bl-lg bg-pitch px-3 py-2 text-right text-pitch-on", className)}>
      <p className="text-label font-bold uppercase text-night-highest">Entradas</p>
      <p className="text-label font-extrabold text-pitch-on">{count}</p>
    </div>
  );
}

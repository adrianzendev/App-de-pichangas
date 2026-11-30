import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/user-avatar";
import { GuestAvatar } from "@/components/pichangas/player-row";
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
export function SeatCount({ match, className }: { match: Pick<MatchSummary, "confirmedCount" | "maxPlayers" | "squad" | "squadTotal">; className?: string }) {
  const shown = (match.squad ?? []).slice(0, 5);
  const extra = (match.squadTotal ?? shown.length) - shown.length;
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {/* Fotos de los inscritos (hasta 5), encimadas; el resto va como +N. */}
      {shown.length > 0 && (
        <ul className="flex -space-x-2" aria-label="Inscritos">
          {shown.map((p, i) => (
            <li key={i} className="rounded-full ring-2 ring-night-low group-hover:ring-gray-50">
              {p.guest ? <GuestAvatar className="size-icon-badge" /> : <UserAvatar name={p.name} avatar={p.avatar} size="xs" />}
            </li>
          ))}
          {extra > 0 && <li className="flex size-icon-badge items-center justify-center rounded-full bg-night-high text-caption font-bold text-night-text ring-2 ring-night-low group-hover:ring-gray-50">+{extra}</li>}
        </ul>
      )}
      <p className="text-label font-bold text-night-text">
        <span className="sr-only">Entradas </span>
        {match.confirmedCount}/{match.maxPlayers}
      </p>
    </div>
  );
}

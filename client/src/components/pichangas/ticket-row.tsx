import { ChevronRight, MapPin } from "lucide-react";
import { NightBadge } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";
import { dayLabel, hasEnded, hasStarted, timeRange12, type MatchSummary } from "@/lib/pichangas";

/** "Empieza en 2 h 15 min" / "Empieza en 40 min" / "Empieza mañana": cuanto falta, en lenguaje corriente. */
function startsIn(iso: string): string {
  const mins = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60_000));
  if (mins < 60) return `Empieza en ${mins} min`;
  if (mins < 24 * 60) {
    const h = Math.floor(mins / 60), m = mins % 60;
    return `Empieza en ${h} h${m ? ` ${m} min` : ""}`;
  }
  const d = Math.floor(mins / (24 * 60));
  return d === 1 ? "Empieza mañana" : `Empieza en ${d} días`;
}

/**
 * Una entrada de "Mis entradas", con forma de ticket (muescas a los lados, talon con la fecha y linea punteada).
 * Muestra lo que importa de la entrada: cuando es, a que partido, cuantas entradas son y si ya se puede entrar.
 * Al tocarla se abre la entrada con el QR.
 */
export function TicketRow({ match, onOpen, className }: { match: MatchSummary; onOpen: () => void; className?: string }) {
  const seats = 1 + (match.playerGuests ?? 0);
  const ended = hasEnded(match);
  const live = hasStarted(match) && !ended;
  const cancelled = match.status === "cancelled";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ver mi entrada de ${match.title}`}
      data-testid={`ticket-${match.id}`}
      className={cn(
        "ticket-shape flex w-full items-stretch rounded-sm bg-night-low text-left transition-colors duration-fast hover:bg-night-high",
        // La mascara de las muescas recorta tambien el anillo de foco: el foco se ve como cambio de color.
        "focus-visible:bg-night-high focus-visible:outline-none",
        (ended || cancelled) && "opacity-70",
        className,
      )}
    >
      {/* Talon: cuando se juega */}
      <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-1 border-r-2 border-dashed border-night-border px-3 py-4 text-center">
        <p className="text-label font-extrabold uppercase text-night-text">{dayLabel(match.startsAt)}</p>
        <p className="text-caption font-bold text-night-muted">{timeRange12(match.startsAt, match.durationMinutes).split(" - ")[0]}</p>
      </div>
      {/* Datos de la entrada */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4">
        <p className="truncate text-subheading font-bold text-night-text">{match.title}</p>
        <p className="flex items-center gap-1 text-label text-night-muted">
          <MapPin className="size-icon-sm shrink-0" aria-hidden />
          <span className="truncate">{match.venue.name}</span>
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-label font-bold text-night-text">{seats} {seats === 1 ? "entrada" : "entradas"}</span>
          {cancelled ? <NightBadge tone="crimson" size="sm">Cancelado</NightBadge>
            : ended ? <NightBadge tone="muted" size="sm">Finalizado</NightBadge>
            : live ? <NightBadge tone="crimson" size="sm">En juego</NightBadge>
            : <NightBadge tone="brand" size="sm">Inscrito</NightBadge>}
          {!ended && !cancelled && !live && <span className="text-caption text-night-muted">{startsIn(match.startsAt)}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center pr-4 text-night-muted" aria-hidden><ChevronRight className="size-icon-lg" /></div>
    </button>
  );
}

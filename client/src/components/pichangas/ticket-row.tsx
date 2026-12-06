import { MINUTE_MS } from "@shared/time";
import { useEffect, useState } from "react";
import { ChevronRight, MapPin } from "lucide-react";
import { NightBadge } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";
import { pluralizeEs } from "@/lib/pluralize";
import { dayLabel, hasEnded, hasStarted, timeRange12, type MatchSummary } from "@/lib/pichangas";

type BadgeTone = Parameters<typeof NightBadge>[0]["tone"];

/**
 * Estado de una entrada: UN solo mapa de etiqueta y tono para la fila de Mis entradas, el pase y la plantilla.
 * "En juego" va en acento (no en rojo): rojo = cancelado.
 */
export function ticketStatus(match: { status: string; startsAt: string; durationMinutes: number }, player?: { status?: string } | null): { label: string; tone: BadgeTone } {
  if (match.status === "cancelled") return { label: "Cancelado", tone: "crimson" };
  if (hasEnded(match) || match.status === "finished") return { label: "Finalizado", tone: "muted" };
  if (player?.status === "waitlist") return { label: "Suplente", tone: "accent" };
  if (hasStarted(match)) return { label: "En juego", tone: "accent" };
  return { label: "Inscrito", tone: "success" };
}

/** Reloj que se actualiza cada minuto (el "Empieza en…" no se queda congelado). */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** "Empieza en 2 h 15 min" / "Empieza en 40 min" / "Empieza mañana": cuanto falta, en lenguaje corriente. */
function startsIn(iso: string, now: number): string {
  const mins = Math.max(0, Math.round((Date.parse(iso) - now) / MINUTE_MS));
  if (mins < 60) return `Empieza en ${mins} min`;
  if (mins < 24 * 60) {
    const h = Math.floor(mins / 60), m = mins % 60;
    return `Empieza en ${h} h${m ? ` ${m} min` : ""}`;
  }
  const d = Math.floor(mins / (24 * 60));
  return pluralizeEs(d, "Empieza mañana", `Empieza en ${d} días`);
}

/**
 * Una entrada de "Mis entradas", con forma de ticket (muescas a los lados, talon con la fecha y linea punteada).
 * Muestra lo que importa de la entrada: cuando es, a que partido, cuantas entradas son y si ya se puede entrar.
 * Al tocarla se abre la entrada con el QR.
 */
export function TicketRow({ match, onOpen, className }: { match: MatchSummary; onOpen: () => void; className?: string }) {
  const now = useMinuteClock();
  const seats = 1 + (match.playerGuests ?? 0);
  const seatsText = `${seats} ${pluralizeEs(seats, "entrada")}`;
  const status = ticketStatus(match);
  const over = status.label === "Cancelado" || status.label === "Finalizado";
  const time = timeRange12(match.startsAt, match.durationMinutes).split(" - ")[0];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Entrada de ${match.title}, ${dayLabel(match.startsAt)} a las ${time}, ${seatsText}, ${status.label}`}
      data-testid={`ticket-${match.id}`}
      className={cn(
        "ticket-shape group relative flex w-full items-stretch rounded-lg bg-night-low text-left transition-colors duration-fast hover:bg-night-high focus-visible:outline-none",
        className,
      )}
    >
      {/* La mascara de las muescas recorta el anillo exterior: el foco se dibuja con un anillo interno, distinto del hover. */}
      <span aria-hidden className="pointer-events-none absolute inset-1 rounded-lg opacity-0 ring-2 ring-inset ring-pitch group-focus-visible:opacity-100" />
      {/* Talon: cuando se juega */}
      <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-1 border-r-2 border-dashed border-night-border px-3 py-4 text-center">
        <p className={cn("text-label font-bold uppercase", over ? "text-night-muted" : "text-night-text")}>{dayLabel(match.startsAt)}</p>
        <p className="text-caption font-bold text-night-muted">{time}</p>
      </div>
      {/* Datos de la entrada */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4">
        <p className={cn("truncate text-subheading font-bold", over ? "text-night-muted" : "text-night-text")}>{match.title}</p>
        <p className="flex items-center gap-1 text-label text-night-muted">
          <MapPin className="size-icon-sm shrink-0" aria-hidden />
          <span className="truncate">{match.venue.name}</span>
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-label font-bold text-night-text">{seatsText}</span>
          <NightBadge tone={status.tone} size="sm">{status.label}</NightBadge>
          {status.label === "Inscrito" && <span className="text-caption text-night-muted">{startsIn(match.startsAt, now)}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center pr-4 text-night-muted" aria-hidden><ChevronRight className="size-icon-lg" /></div>
    </button>
  );
}

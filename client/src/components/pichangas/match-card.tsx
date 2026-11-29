import { surfaceClass } from "@/components/pichangas/surface";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { HostAvatar } from "@/components/pichangas/host-avatar";
import { NightBadge } from "@/components/pichangas/night-ui";
import { VenueGallery } from "@/components/pichangas/venue-gallery";
import { isRecent, useSeenMatches } from "@/lib/seen-matches";
import { coverPhotos, dayLabel, priceLabel, spotsLeft, timeRange12, type MatchSummary } from "@/lib/pichangas";

interface MatchCardProps {
  match: MatchSummary;
  /** true = ya pague mi cupo (solo entonces "Inscrito" y hay pase); cualquier otro valor = "Unirme". */
  paid?: boolean;
  selected?: boolean;
  onOpen: (id: string) => void;
  /** Abre siempre el detalle (con cupo pagado `onOpen` lleva al pase). Se usa en el boton "Ver detalle" del modo lista. */
  onDetail?: (id: string) => void;
  /** Modo lista (escritorio, desde lg): foto a la izquierda y los datos a la derecha, una tarjeta por fila. En movil sigue apilada. */
  row?: boolean;
}

// Tarjeta del feed, version Bento minimalista: foto de portada como celda, titulo y cancha, tres celdas de datos
// (cuando, cupos, cuota) y abajo quien organiza con la accion. Los datos que la app aun no guarda no se inventan.
export function MatchCard({ match, paid, selected, onOpen, onDetail, row }: MatchCardProps) {
  const left = spotsLeft(match);
  const seen = useSeenMatches();
  // "Nuevo": creado hace poco y que esta persona todavia no abrio (ni esta anotada).
  const isNew = !seen.has(match.id) && isRecent(match.createdAt) && !match.playerStatus;
  // Solo dos botones: "Inscrito" si ya pague, "Unirme" en cualquier otro caso (no anotado o anotado sin pagar).
  paid = paid === true;

  return (
    <article
      onClick={() => onOpen(match.id)}
      className={cn(
        surfaceClass(), "flex min-w-0 cursor-pointer flex-col overflow-hidden transition-colors duration-fast hover:bg-night-high",
        row && "lg:flex-row",
        selected && "ring-1 ring-night-outline",
      )}
      data-testid={`match-card-${match.id}`}
    >
      {/* Foto de portada a sangre completa: llega a los bordes de la tarjeta (sin margen). */}
      <div className={cn("relative h-32 bg-night-high", row && "lg:h-auto lg:min-h-44 lg:w-56 lg:shrink-0")}>
        <VenueGallery venue={{ photos: coverPhotos(match) }} alt={`Cancha ${match.venue.name}`} className={cn("h-full w-full", row && "lg:absolute lg:inset-0")} />
        {isNew && (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-pitch px-3 py-1 text-caption font-extrabold uppercase text-pitch-on" data-testid="badge-new">Nuevo</span>
        )}
        {/* Cupos ocupados: pegado a la esquina superior derecha de la foto (solo movil). */}
        <div className={cn("pointer-events-none absolute right-0 top-0 rounded-bl-lg bg-pitch px-3 py-2 text-right text-pitch-on", row && "lg:hidden")}>
          <p className="text-label font-bold uppercase text-night-highest">Cupos</p>
          <p className="text-label font-extrabold text-pitch-on">{match.confirmedCount}/{match.maxPlayers}</p>
        </div>
      </div>

      <div className={cn("flex flex-col gap-3 p-3", row && "lg:min-w-0 lg:flex-1 lg:p-4")}>
      <div className="flex items-start justify-between gap-3">
      <header className="min-w-0 flex-1 px-1">
        {/* Cuando se juega (dia y hora) va aqui y no sobre la foto: asi la cancha se ve completa. */}
        <p className="mb-2 inline-flex max-w-full items-center gap-2 rounded-full bg-night-lowest px-3 py-1 text-label font-extrabold uppercase text-night-text">
          {dayLabel(match.startsAt)}
          <span className="truncate font-bold normal-case">· {timeRange12(match.startsAt, match.durationMinutes)}</span>
        </p>
        {/* Estado: etiqueta aparte del boton. */}
        {paid && <NightBadge tone="brand" size="sm" className="mb-2 ml-2 inline-block align-top">Inscrito</NightBadge>}
        <h3 className="truncate text-subheading font-bold text-night-text">{match.title}</h3>
        <p className="truncate text-label text-night-muted">{match.venue.name} · {match.venue.district}</p>
      </header>
      {row && <p className="hidden shrink-0 text-subheading font-extrabold text-night-text lg:block">{priceLabel(match.pricePerPlayer)}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {/* Anfitrion: su foto con el pito de arbitro (HostAvatar) en lugar de la palabra "Organiza". */}
        <p className="flex min-w-0 items-center gap-2 px-1 text-label font-bold text-night-text" title="Organizador">
          <HostAvatar name={match.organizerName} avatar={match.organizerAvatar} />
          <span className="truncate">{match.organizerName}</span>
        </p>
        {row && <p className="hidden text-label lg:block"><span className="text-night-muted">Cupos </span><span className="font-bold text-night-text">{match.confirmedCount}/{match.maxPlayers}</span></p>}
      </div>

      <footer className={cn("mt-2 flex items-center justify-between gap-3", row && "lg:mt-auto lg:justify-start")}>
        {/* Cuota por jugador. */}
        <p className={cn("shrink-0 text-subheading font-extrabold text-night-text", row && "lg:hidden")}>{priceLabel(match.pricePerPlayer)}</p>
        <Button
          // "Unirme" siempre esta disponible (aunque ya estes inscrito puedes comprar mas cupos); el estado va en la etiqueta "Inscrito".
          variant="pitch-solid"
          size="compact"
          className="shrink-0 uppercase"
          aria-label={`Unirme a ${match.title}`}
          onClick={(e) => { e.stopPropagation(); (onDetail ?? onOpen)(match.id); }}
        >
          Unirme
        </Button>
        {row && (
          <Button
            variant="night-secondary" size="compact" className="hidden shrink-0 uppercase lg:inline-flex"
            aria-label={paid ? `Ver mi pase de ${match.title}` : `Ver detalle de ${match.title}`}
            onClick={(e) => { e.stopPropagation(); (paid ? onOpen : (onDetail ?? onOpen))(match.id); }}
          >
            {paid ? "Ver mi pase" : "Ver detalle"}
          </Button>
        )}
      </footer>
      </div>
    </article>
  );
}

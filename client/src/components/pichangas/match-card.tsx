import { surfaceClass } from "@/components/pichangas/surface";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { HostAvatar } from "@/components/pichangas/host-avatar";
import { TicketButton } from "@/components/pichangas/ticket-button";
import { NightBadge } from "@/components/pichangas/night-ui";
import { VenueGallery } from "@/components/pichangas/venue-gallery";
import { isRecent, useSeenMatches } from "@/lib/seen-matches";
import { hasStarted } from "@/lib/pichangas";
import { MatchPrice, MatchWhen, SeatCount } from "@/components/pichangas/match-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { coverPhotos, spotsLeft, type MatchSummary } from "@/lib/pichangas";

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
  // En juego: ya empezo, no se puede uno inscribir (solo ver el pase quien ya esta dentro).
  const started = hasStarted(match);
  // "Nuevo": creado hace poco y que esta persona todavia no abrio (ni esta anotada).
  const isNew = !seen.has(match.id) && isRecent(match.createdAt) && !match.playerStatus;
  // Solo dos botones: "Inscrito" si ya pague, "Unirme" en cualquier otro caso (no anotado o anotado sin pagar).
  paid = paid === true;

  return (
    <article
      onClick={() => (onDetail ?? onOpen)(match.id)}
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
          <NightBadge tone="brand" size="sm" className="pointer-events-none absolute bottom-3 left-3 font-extrabold uppercase" data-testid="badge-new">Nuevo</NightBadge>
        )}
        {/* Cupos ocupados: pegado a la esquina superior derecha de la foto (solo movil). */}
        <SeatCount variant="corner" match={match} className={cn(row && "lg:hidden")} />
      </div>

      <div className={cn("flex flex-col gap-3 p-3", row && "lg:min-w-0 lg:flex-1 lg:p-4")}>
      <div className="flex items-start justify-between gap-3">
      <header className="min-w-0 flex-1 px-1">
        {/* Cuando se juega (dia y hora) va aqui y no sobre la foto: asi la cancha se ve completa. */}
        <MatchWhen strong match={match} className="mb-2" />
        {/* Estado: etiqueta aparte del boton. */}
        {paid && <NightBadge tone="brand" size="sm" className="mb-2 ml-2 inline-block align-top">Inscrito</NightBadge>}
        {started && <NightBadge tone="crimson" size="sm" className="mb-2 ml-2 inline-block align-top">En juego</NightBadge>}
        <h3 className="truncate text-subheading font-bold text-night-text">{match.title}</h3>
        <p className="truncate text-label text-night-muted">{match.venue.name} · {match.venue.district}</p>
      </header>
      {row && <MatchPrice match={match} className="hidden lg:block" />}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {/* Anfitrion: su foto con el pito de arbitro (HostAvatar) en lugar de la palabra "Organiza". */}
        <p className="flex min-w-0 items-center gap-2 px-1 text-label font-bold text-night-text" title="Organizador">
          <HostAvatar name={match.organizerName} avatar={match.organizerAvatar} />
          <span className="truncate">{match.organizerName}</span>
        </p>
        {row && <SeatCount variant="inline" match={match} className="hidden lg:block" />}
      </div>

      <footer className={cn("mt-2 flex items-center justify-between gap-3", row && "lg:mt-auto lg:justify-start")}>
        {/* Cuota por jugador. */}
        <MatchPrice match={match} className={cn(row && "lg:hidden")} />
        <Button
          // "Unirme" siempre esta disponible (aunque ya estes inscrito puedes comprar mas entradas); el estado va en la etiqueta "Inscrito".
          variant={started ? "night-secondary" : "pitch-solid"}
          size="compact"
          className={cn("shrink-0 uppercase", row && paid && "lg:hidden")}
          disabled={started}
          aria-label={started ? `Inscripciones cerradas: ${match.title} ya empezó` : `Unirme a ${match.title}`}
          onClick={(e) => { e.stopPropagation(); (onDetail ?? onOpen)(match.id); }}
        >
          {started ? "Cerrado" : "Unirme"}
        </Button>
        {/* Con inscripcion pagada el segundo boton lleva al pase; "Ver detalle" ya no existe (Unirme y la tarjeta abren el detalle). */}
        {row && paid && (
          <TicketButton
            className="hidden lg:inline-flex"
            aria-label={`Ver mi entrada de ${match.title}`}
            onClick={(e) => { e.stopPropagation(); onOpen(match.id); }}
          >
            Ver mi entrada
          </TicketButton>
        )}
      </footer>
      </div>
    </article>
  );
}

/** Esqueleto con la misma estructura que MatchCard (foto + datos + boton): al cargar no hay salto de altura. */
export function MatchCardSkeleton({ row }: { row?: boolean }) {
  return (
    <div className={cn(surfaceClass(), "flex flex-col overflow-hidden", row && "lg:flex-row")} aria-hidden>
      <Skeleton className={cn("h-32 w-full rounded-none", row && "lg:h-auto lg:min-h-44 lg:w-56 lg:shrink-0")} />
      <div className={cn("flex flex-1 flex-col gap-3 p-3", row && "lg:p-4")}>
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-2 h-10 w-24 rounded-full" />
      </div>
    </div>
  );
}

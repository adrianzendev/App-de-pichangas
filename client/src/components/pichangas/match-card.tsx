import { CalendarDays, MapPin, Users } from "lucide-react";
import { surfaceClass } from "@/components/pichangas/surface";
import { cn } from "@/lib/utils";
import { NightBadge } from "@/components/pichangas/night-ui";
import { RING } from "@/components/pichangas/night-controls";
import { NightSkeleton } from "@/components/pichangas/night-states";
import { VenueGallery } from "@/components/pichangas/venue-gallery";
import { isRecent, useSeenMatches } from "@/lib/seen-matches";
import { hasEnded, hasStarted } from "@/lib/pichangas";
import { MatchPrice, MatchWhen, SeatCount } from "@/components/pichangas/match-bits";
import { coverPhotos, spotsLeft, type MatchSummary } from "@/lib/pichangas";

interface MatchCardProps {
  match: MatchSummary;
  /** true = ya pague mi cupo (solo entonces "Inscrito"); cualquier otro valor = sin insignia. */
  paid?: boolean;
  /** Abre el detalle de la pichanga (clic en la tarjeta, o Enter/Espacio sobre el boton que la cubre). */
  onOpen: (id: string) => void;
  /** Modo lista (escritorio, desde lg): foto a la izquierda y los datos a la derecha, una tarjeta por fila. En movil sigue apilada. */
  row?: boolean;
}

// Tarjeta del feed, version Bento minimalista: foto de portada como celda, titulo y cancha, tres celdas de datos
// (cuando, cupos, cuota) y abajo quien organiza con la accion. Los datos que la app aun no guarda no se inventan.
export function MatchCard({ match, paid, onOpen, row }: MatchCardProps) {
  const left = spotsLeft(match);
  const seen = useSeenMatches();
  // "En juego" solo entre la hora de inicio y la de fin; despues del fin el partido esta "Finalizado".
  const ended = hasEnded(match);
  const cancelled = match.status === "cancelled";
  const live = hasStarted(match) && !ended && !cancelled;
  // "Nuevo": creado hace poco y que esta persona todavia no abrio (ni esta anotada).
  // Urgencia: pocas entradas libres (hasta 5, o el 25% del cupo si es menor; minimo 2). Con 1 sola: "Última entrada".
  const lowThreshold = Math.min(5, Math.max(2, Math.ceil(match.maxPlayers * 0.25)));
  const lowLeft = !paid && !ended && !live && !cancelled && left > 0 && left <= lowThreshold;
  const isNew = !seen.has(match.id) && isRecent(match.createdAt) && !match.playerStatus;
  // "Inscrito" solo si ya pague; cualquier otro caso (no anotado, o anotado sin pagar) no lleva insignia.
  paid = paid === true;

  // Cupos: mismo icono, tamano y color que la fecha y la cancha.
  const seats = (
    <div className="flex items-center gap-1">
      <Users className="size-icon-md shrink-0 text-night-muted" aria-hidden />
      <SeatCount match={match} />
    </div>
  );

  return (
    // El clic con mouse lo recibe el <article>; el teclado y los lectores de pantalla usan el boton que cubre la tarjeta (su clic sube hasta aqui).
    <article
      onClick={() => onOpen(match.id)}
      className={cn(
        surfaceClass(), "group relative flex min-w-0 cursor-pointer flex-col overflow-hidden transition-colors duration-fast hover:bg-gray-50",
        row && "border border-night-border bg-night-lowest lg:flex-row",
      )}
      data-testid={`match-card-${match.id}`}
    >
      {/* Foto de portada a sangre completa: llega a los bordes de la tarjeta (sin margen). */}
      <div className={cn("relative h-32 bg-night-high", row && "lg:h-auto lg:min-h-36 lg:w-56 lg:shrink-0")}>
        <VenueGallery venue={{ photos: coverPhotos(match) }} alt={`Cancha ${match.venue.name}`} className={cn("h-full w-full", row && "lg:absolute lg:inset-0")} />
        {paid && <NightBadge tone="brand" size="sm" className="pointer-events-none absolute right-3 top-3">Inscrito</NightBadge>}
        {lowLeft && (
          <NightBadge tone="crimson" size="sm" className="pointer-events-none absolute left-3 top-3" data-testid="badge-low">{left === 1 ? "Última entrada" : `Quedan ${left} entradas`}</NightBadge>
        )}
        {isNew && (
          <NightBadge tone="white" size="sm" className="pointer-events-none absolute bottom-3 left-3 uppercase" data-testid="badge-new">Nuevo</NightBadge>
        )}
      </div>

      <div className={cn("flex min-w-0 flex-col gap-3 p-3", row && "lg:flex-1 lg:p-4")}>
        <header className="flex min-w-0 flex-col gap-1">
          <h3 className={cn("break-words text-subheading font-bold text-night-text", !row && "order-1")}>{match.title}</h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="flex items-center gap-1 text-label text-night-muted">
              <CalendarDays className="size-icon-md shrink-0" aria-hidden />
              <MatchWhen match={match} />
            </p>
            {live && <NightBadge tone="accent" size="sm">En juego</NightBadge>}
            {ended && !cancelled && <NightBadge tone="muted" size="sm">Finalizado</NightBadge>}
            {cancelled && <NightBadge tone="crimson" size="sm">Cancelado</NightBadge>}
          </div>
          <p className={cn("flex items-start gap-1 text-label text-night-muted", !row && "order-2")}>
            <MapPin className="size-icon-md shrink-0 fill-current text-night-muted [&_circle]:fill-night-lowest" aria-hidden />
            <span className="min-w-0 break-words">{match.venue.name} · {match.venue.district}</span>
          </p>
          {row && seats}
        </header>

        <div className="mt-auto flex flex-wrap items-center gap-2">
          {!row && seats}
          <MatchPrice match={match} className="ml-auto" />
        </div>
      </div>

      <button
        type="button"
        aria-label={`Ver ${match.title}, ${match.venue.name}`}
        className={cn("pointer-events-none absolute inset-0 z-base rounded-lg", RING, "focus-visible:ring-inset focus-visible:ring-offset-0")}
      />
    </article>
  );
}

/** Esqueleto con la misma estructura que MatchCard (foto + fecha/titulo/cancha + cupos y precio): al cargar no hay salto de altura. */
export function MatchCardSkeleton({ row }: { row?: boolean }) {
  return (
    <div className={cn(surfaceClass(), "flex flex-col overflow-hidden", row && "border border-night-border bg-night-lowest lg:flex-row")} aria-hidden>
      <NightSkeleton className={cn("h-32 w-full rounded-none", row && "lg:h-auto lg:min-h-36 lg:w-56 lg:shrink-0")} />
      <div className={cn("flex min-w-0 flex-1 flex-col gap-3 p-3", row && "lg:p-4")}>
        <div className="space-y-2">
          <NightSkeleton className="h-4 w-32 rounded-row" />
          <NightSkeleton className="h-7 w-3/4 rounded-row" />
          <NightSkeleton className="h-5 w-1/2 rounded-row" />
        </div>
        <div className="mt-auto flex items-end justify-between gap-3">
          <NightSkeleton className="h-6 w-24 rounded-row" />
          <NightSkeleton className="h-7 w-14 rounded-row" />
        </div>
      </div>
    </div>
  );
}

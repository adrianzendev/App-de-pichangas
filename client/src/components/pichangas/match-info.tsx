import type { ReactNode } from "react";
import { CalendarDays, Clock, Layers, MapPin, Timer, Users } from "lucide-react";
import { DirectionsButton } from "@/components/pichangas/directions-button";
import { InfoTitle, InfoValue, OrganizerCard } from "@/components/pichangas/detail-cards";
import { cn } from "@/lib/utils";
import { LIMA_TZ, fmtDateShort } from "@/lib/date-format";
import { pluralizeEs } from "@/lib/pluralize";
import { FORMAT_LABEL, SURFACE_LABEL, dayLabel, timeRange12, type MatchSummary } from "@/lib/pichangas";

/** "sábado, 28 nov": dia de la semana + fecha corta, siempre en hora de Lima. Hoy y mañana se anteponen ("Mañana, martes, 1 dic") para coincidir con la tarjeta y la entrada. */
const dateText = (iso: string) => {
  const full = `${new Date(iso).toLocaleDateString("es-PE", { timeZone: LIMA_TZ, weekday: "long" })}, ${fmtDateShort(iso, LIMA_TZ)}`;
  const rel = dayLabel(iso);
  return rel === "Hoy" || rel === "Mañana" ? `${rel}, ${full}` : full;
};

/** Fila de datos: icono + titulo en negrita + valor en peso normal (+ accion a la derecha, p. ej. "Como llegar"). */
export function InfoRow({ icon: Icon, title, children, action, className }: { icon: typeof MapPin; title: string; children: ReactNode; /** Boton a la derecha de la fila (p. ej. "Cómo llegar"). */ action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Icon className="size-icon-md shrink-0 self-start text-pitch" aria-hidden />
      <div className="min-w-0 flex-1">
        <InfoTitle>{title}</InfoTitle>
        <InfoValue>{children}</InfoValue>
      </div>
      {action}
    </div>
  );
}

/**
 * Datos del partido (Fecha, Hora, Duracion, Formato, Superficie, Direccion con "Como llegar" y, si se pasa `organizer`, el Anfitrion).
 * Una sola fuente: la usan el detalle del partido y la entrada con QR (que la lleva dentro del ticket, sin anfitrion).
 */
export function MatchInfo({ match, organizer, className, hideWhen }: {
  match: Pick<MatchSummary, "startsAt" | "durationMinutes" | "format" | "venue">;
  organizer?: { name: string; avatar?: string | null; bio?: string | null; isMe?: boolean };
  className?: string;
  /** Oculta Fecha y Hora cuando la pantalla ya las muestra arriba (la entrada). */
  hideWhen?: boolean;
}) {
  return (
    <section aria-label="Datos del partido" className={className}>
      {/* Dos columnas: los datos cortos se emparejan y los largos (superficie, direccion) ocupan toda la fila. */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        {!hideWhen && (
          <>
            <InfoRow icon={CalendarDays} title="Fecha">
              {dateText(match.startsAt)}
            </InfoRow>
            <InfoRow icon={Clock} title="Hora">
              {timeRange12(match.startsAt, match.durationMinutes)}
            </InfoRow>
          </>
        )}
        <InfoRow icon={Timer} title="Duración">
          {match.durationMinutes} {pluralizeEs(match.durationMinutes, "minuto")}
        </InfoRow>
        <InfoRow icon={Users} title="Formato">
          {FORMAT_LABEL[match.format] ?? match.format}
        </InfoRow>
        <InfoRow icon={Layers} title="Superficie" className="col-span-2">
          {SURFACE_LABEL[match.venue.surface] ?? match.venue.surface}
        </InfoRow>
        <InfoRow icon={MapPin} title="Dirección" action={<DirectionsButton venue={match.venue} />} className="col-span-2">
          {match.venue.name}
          <br />
          {match.venue.address ? `${match.venue.address}, ` : ""}{match.venue.district}
        </InfoRow>
      </div>

      {/* El anfitrion vive dentro de los datos del partido, debajo de la direccion. */}
      {organizer && <OrganizerCard name={organizer.name} avatar={organizer.avatar} bio={organizer.bio} isMe={organizer.isMe} className="mt-4 border-t border-night-high pt-4" />}
    </section>
  );
}

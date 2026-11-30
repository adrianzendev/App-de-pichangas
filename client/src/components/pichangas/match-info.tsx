import type { ReactNode } from "react";
import { CalendarDays, Clock, Layers, MapPin, Timer, Users } from "lucide-react";
import { DirectionsButton } from "@/components/pichangas/directions-button";
import { InfoTitle, InfoValue, OrganizerCard } from "@/components/pichangas/detail-cards";
import { cn } from "@/lib/utils";
import { FORMAT_LABEL, SURFACE_LABEL, timeRange12, type MatchSummary } from "@/lib/pichangas";

/** Fila de datos: icono + titulo en negrita + valor en peso normal (+ accion a la derecha, p. ej. "Como llegar"). */
export function InfoRow({ icon: Icon, title, children, action, className }: { icon: typeof MapPin; title: string; children: ReactNode; /** Boton a la derecha de la fila (p. ej. "Cómo llegar"). */ action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Icon className="size-5 shrink-0 self-start text-aqua" aria-hidden />
      <div className="min-w-0 flex-1">
        <InfoTitle>{title}</InfoTitle>
        <InfoValue>{children}</InfoValue>
      </div>
      {action}
    </div>
  );
}

/**
 * Datos del partido (Fecha, Hora, Duracion, Formato, Superficie, Direccion con "Como llegar" y Anfitrion).
 * Una sola fuente: la usan el detalle del partido y la entrada con QR.
 */
export function MatchInfo({ match, organizer, className }: {
  match: Pick<MatchSummary, "startsAt" | "durationMinutes" | "format" | "venue">;
  organizer: { name: string; avatar?: string | null; bio?: string | null; isMe?: boolean };
  className?: string;
}) {
  return (
    <section aria-label="Datos del partido" className={className}>
      {/* Dos columnas: los datos cortos se emparejan y los largos (superficie, direccion) ocupan toda la fila. */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        <InfoRow icon={CalendarDays} title="Fecha">
          {new Date(match.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "long", day: "numeric", month: "long" })}
        </InfoRow>
        <InfoRow icon={Clock} title="Hora">
          {timeRange12(match.startsAt, match.durationMinutes)}
        </InfoRow>
        <InfoRow icon={Timer} title="Duración">
          {match.durationMinutes} minutos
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
      <OrganizerCard name={organizer.name} avatar={organizer.avatar} bio={organizer.bio} isMe={organizer.isMe} className="mt-4 border-t border-night-high pt-4" />
    </section>
  );
}

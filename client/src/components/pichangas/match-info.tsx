import type { ReactNode } from "react";
import { CalendarDays, Clock, Layers, MapPin, Timer, Users } from "lucide-react";
import { DirectionsButton } from "@/components/pichangas/directions-button";
import { InfoTitle, InfoValue, OrganizerCard } from "@/components/pichangas/detail-cards";
import { cn } from "@/lib/utils";
import { LIMA_TZ } from "@/lib/date-format";
import { pluralizeEs } from "@/lib/pluralize";
import { FORMAT_LABEL, SURFACE_LABEL, dayLabel, timeRange12, type MatchSummary } from "@/lib/pichangas";

/** Fecha en hora de Lima con el mes completo ("Mañana 1 de diciembre", "viernes, 4 de diciembre"). */
const dateText = (iso: string) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString("es-PE", { timeZone: LIMA_TZ, day: "numeric" });
  const month = d.toLocaleDateString("es-PE", { timeZone: LIMA_TZ, month: "long" }).toLowerCase();
  const rel = dayLabel(iso);
  if (rel === "Hoy" || rel === "Mañana") return `${rel} ${day} de ${month}`;
  const weekday = d.toLocaleDateString("es-PE", { timeZone: LIMA_TZ, weekday: "long" });
  return `${weekday}, ${day} de ${month}`;
};

/** Fila de datos: icono + titulo en negrita + valor en peso normal (+ accion a la derecha, p. ej. "Como llegar"). */
export function InfoRow({ icon: Icon, title, children, action, className }: { icon?: typeof MapPin; title: string; children: ReactNode; /** Boton a la derecha de la fila (p. ej. "Cómo llegar"). */ action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {Icon && <Icon data-info-icon="" className="size-icon-md shrink-0 self-start text-pitch" aria-hidden />}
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
export function MatchInfo({ match, organizer, className, layout = "detail" }: {
  match: Pick<MatchSummary, "startsAt" | "durationMinutes" | "format" | "venue">;
  organizer?: { name: string; avatar?: string | null; bio?: string | null; isMe?: boolean };
  className?: string;
  layout?: "detail" | "pass";
}) {
  const isPass = layout === "pass";
  return (
    <section aria-label="Datos del partido" className={cn(isPass && "[&_[data-info-icon]]:text-night-text", className)}>
      {/* Dos columnas: los datos cortos se emparejan y los largos (superficie, direccion) ocupan toda la fila. */}
      <div className={cn("grid grid-cols-2 gap-4", isPass && "xl:grid-cols-6 xl:gap-y-5")}>
        <InfoRow icon={CalendarDays} title="Fecha" className={isPass ? "xl:col-span-3" : undefined}>
          {dateText(match.startsAt)}
        </InfoRow>
        <InfoRow icon={Clock} title="Hora" className={isPass ? "xl:col-span-3" : undefined}>
          {timeRange12(match.startsAt, match.durationMinutes)}
        </InfoRow>
        <InfoRow
          icon={MapPin}
          title="Dirección"
          action={<DirectionsButton venue={match.venue} className={isPass ? undefined : "lg:justify-self-start"} />}
          className={cn(
            "col-span-2",
            isPass ? "flex-wrap xl:col-span-6" : "lg:relative lg:grid lg:grid-cols-2 lg:gap-x-4 lg:[&>[data-info-icon]]:absolute lg:[&>[data-info-icon]]:left-0 lg:[&>[data-info-icon]]:top-0 lg:[&>div]:pl-7",
          )}
        >
          {match.venue.name}
          <br />
          {match.venue.address ? `${match.venue.address}, ` : ""}{match.venue.district}
        </InfoRow>
        <InfoRow icon={Timer} title="Duración" className={isPass ? "xl:col-span-2" : undefined}>
          {match.durationMinutes} {pluralizeEs(match.durationMinutes, "minuto")}
        </InfoRow>
        <InfoRow icon={Users} title="Formato" className={isPass ? "xl:col-span-2 xl:border-l xl:border-night-border xl:pl-3" : undefined}>
          {FORMAT_LABEL[match.format] ?? match.format}
        </InfoRow>
        <InfoRow icon={Layers} title="Superficie" className={cn("col-span-2", isPass && "xl:border-l xl:border-night-border xl:pl-3")}>
          {SURFACE_LABEL[match.venue.surface] ?? match.venue.surface}
        </InfoRow>
      </div>

      {/* El anfitrion vive dentro de los datos del partido, debajo de la direccion. */}
      {organizer && <OrganizerCard name={organizer.name} avatar={organizer.avatar} bio={organizer.bio} isMe={organizer.isMe} className="mt-4 border-t border-night-high pt-4" />}
    </section>
  );
}

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { surfaceClass } from "@/components/pichangas/surface";
import { HostAvatar } from "@/components/pichangas/host-avatar";
import { RING } from "@/components/pichangas/night-controls";
import { NightHeading } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";

// Tarjetas del detalle de una pichanga (tema Pichanga Black). Una sola fuente para cada tipo; el detalle solo las compone.

/** Tarjeta con titulo (y texto de apoyo opcional) y contenido: Suplentes, Descripción. */
export function SectionCard({ title, description, className, children }: { title: string; description?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cn(surfaceClass(), "space-y-3 p-card-pad", className)} aria-label={title}>
      <NightHeading level={2}>{title}</NightHeading>
      {description && <p className="text-label text-night-muted">{description}</p>}
      {children}
    </section>
  );
}

/** Tarjeta plegable (cerrada por defecto): Reglas del encuentro. */
export function CollapsibleCard({ title, className, lazy, children }: { title: string; className?: string; /** Monta el contenido solo cuando se abre la tarjeta (p. ej. un chat que consulta el servidor). */ lazy?: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className={cn(surfaceClass(), "group px-card-pad py-1", className)} onToggle={(e) => setOpened(e.currentTarget.open)}>
      <summary className={cn("flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-sm text-label font-semibold text-night-muted transition-colors duration-fast hover:text-night-text [&::-webkit-details-marker]:hidden", RING)}>
        {title}
        <ChevronDown className="size-icon-md transition-transform duration-fast group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-3 pt-1">{(!lazy || opened) && children}</div>
    </details>
  );
}

/** Titulo de una fila de datos: Fecha, Hora, Duracion, Formato, Superficie, Direccion y Organizador comparten el mismo rotulo. */
export function InfoTitle({ children, as: Tag = "p" }: { children: ReactNode; as?: "p" | "h2" }) {
  return <Tag className="text-label font-semibold text-night-text" data-ui="InfoTitle">{children}</Tag>;
}

/** Contenido de una fila de datos (debajo del titulo): mismo tamano, peso y color en toda la tarjeta, tambien en el organizador. */
export function InfoValue({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("text-label font-normal text-night-muted", className)}>{children}</div>;
}

/** Fila del organizador: va dentro de la tarjeta de datos del partido (no ocupa cupo de la plantilla). */
/** `compact` (tarjetas del feed): solo avatar + nombre, sin el titulo "Anfitrión" (el pito del avatar ya lo indica). */
export function OrganizerCard({ name, avatar, isMe, compact, bio, className }: { name: string; avatar?: string | null; isMe?: boolean; compact?: boolean; bio?: string | null; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)} aria-label="Anfitrión">
      <HostAvatar name={name} avatar={avatar} size="sm" />
      <div className="min-w-0">
        {!compact && <InfoTitle>Anfitrión</InfoTitle>}
        <InfoValue className="truncate">{name}{isMe ? " (tú)" : ""}</InfoValue>
        {!compact && bio && <InfoValue className="mt-1 line-clamp-3 whitespace-pre-line">{bio}</InfoValue>}
      </div>
    </div>
  );
}

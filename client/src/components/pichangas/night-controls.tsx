import { ItemTitle } from "@/components/ui/item-title";
import { type ButtonHTMLAttributes, type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";
import { PRESS, RING } from "@/components/ui/control-styles";
import { cn } from "@/lib/utils";

// Controles del tema "Pichanga Black" (jugador y host). Son la UNICA fuente de botones y campos de /play: las pantallas no
// escriben <button> ni <input> a mano (check:field-rules lo vigila). Colores: tokens night/pitch/crimson de index.css.

// El foco de botones, chips y enlaces vive en components/ui/control-styles (fuente unica).
export { RING };

// ───────────── Navegacion ─────────────

export interface NightNavButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  /** "side" = fila del menu lateral de escritorio; "drawer" = fila del menu lateral en movil (hoja, texto de 16px); "profile" = la cuenta abajo del menu lateral; "bottom" = barra inferior movil. */
  variant: "side" | "drawer" | "profile" | "bottom";
  active?: boolean;
  icon?: LucideIcon;
  label?: string;
  children?: ReactNode;
}

/** Opcion de navegacion del armazon del jugador: una sola pieza para el menu lateral, la cuenta y la barra inferior. */
export function NightNavButton({ variant, active, icon: Icon, label, children, className, ...props }: NightNavButtonProps) {
  const bottom = variant === "bottom";
  const base = bottom
    ? cn("group flex flex-1 flex-col items-center justify-center gap-1 text-caption font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pitch", active ? "text-night-text" : "text-night-muted")
    : cn(
        // text-nav (18px) es solo del menu lateral de escritorio; la hoja movil usa el texto de cuerpo (16px).
        "flex h-12 items-center gap-3 rounded-full px-3 font-medium text-night-text transition-colors duration-fast hover:bg-night-low",
        variant === "drawer" ? "text-body" : "text-nav",
        RING,
        variant === "side" ? "whitespace-nowrap" : "w-full text-left",
        // El activo se marca con fondo gris (mismo peso que los demas: el texto no cambia de ancho); el hover usa un gris mas suave.
        active && "bg-night-high hover:bg-night-high",
      );
  // Menu lateral: el icono activo lleva trazo grueso, junto al fondo gris.
  const icon = Icon && <Icon className="size-icon-nav shrink-0" strokeWidth={active && !bottom ? 2.75 : undefined} aria-hidden />;
  return (
    <button type="button" aria-current={active ? "page" : undefined} data-ui="NightNavButton" className={cn(base, className)} {...props}>
      {/* Barra inferior: la pestana activa lleva una pastilla detras del icono; el color solo no basta para distinguirla. */}
      {bottom && icon ? <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-fast", active ? "bg-night-high" : "group-hover:bg-night-low group-active:bg-night-high")}>{icon}</span> : icon}
      {label && (bottom ? <span>{label}</span> : <span className="min-w-0 truncate" title={typeof label === "string" ? label : undefined}>{label}</span>)}
      {children}
    </button>
  );
}

// ───────────── Fila de lista ─────────────

/**
 * Fila de una lista seleccionable (chats): icono redondo + titulo + subtitulo. A la derecha, alineados con cada linea:
 * `meta` junto al titulo (fecha del partido) y `metaBottom` junto al subtitulo (hora del ultimo mensaje). Activa = fondo gris (night-high).
 */
export function NightListRow({ active, expanded, icon, title, subtitle, meta, metaBottom, onClick }: { active?: boolean; /** Fila que despliega contenido debajo (acordeon). */ expanded?: boolean; icon?: ReactNode; title: string; subtitle: string; meta?: ReactNode; metaBottom?: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      aria-expanded={expanded}
      onClick={onClick}
      data-ui="NightListRow"
      className={cn("flex w-full items-center gap-3 rounded-row px-3 py-3 text-left transition-colors duration-fast", RING, PRESS, active ? "bg-gray-100" : "hover:bg-gray-50")}
    >
      {icon && <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-night-high text-pitch" aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <ItemTitle as="span" lines={2} title={title}>{title}</ItemTitle>
          {meta && <span className="shrink-0 text-caption text-night-muted">{meta}</span>}
        </span>
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-caption text-night-muted">{subtitle}</span>
          {metaBottom && <span className="shrink-0 text-caption text-night-muted">{metaBottom}</span>}
        </span>
      </span>
    </button>
  );
}

// ───────────── Baldosa de accion ─────────────

export function NightTile({ icon, label, onClick, href }: { icon: ReactNode; label: string; onClick?: () => void; href?: string }) {
  const className = cn(
    "flex min-h-14 min-w-0 items-center justify-center gap-2 rounded-lg border px-2 py-3 text-center text-label font-semibold transition-colors duration-fast xl:gap-3",
    "border-night-border bg-night-lowest text-night-text hover:bg-night-low",
    PRESS,
    RING,
  );
  const content = (
    <>
      <span className="shrink-0" aria-hidden>{icon}</span>
      {label}
    </>
  );
  return href
    ? <a href={href} target="_blank" rel="noreferrer" data-ui="NightTile" className={className}>{content}<span className="sr-only"> (se abre en una pestaña nueva)</span></a>
    : <button type="button" onClick={onClick} data-ui="NightTile" className={className}>{content}</button>;
}

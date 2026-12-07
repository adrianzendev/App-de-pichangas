import { forwardRef, useId, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { RING } from "@/components/ui/control-styles";
import { cn } from "@/lib/utils";

// Controles del tema "Pichanga Black" (jugador y host). Son la UNICA fuente de botones y campos de /play: las pantallas no
// escriben <button> ni <input> a mano (check:field-rules lo vigila). Colores: tokens night/pitch/crimson de index.css.

// El foco de botones, chips y enlaces vive en components/ui/control-styles (fuente unica).
export { RING };

// ───────────── Botones ─────────────

/** Accion de texto sin caja ("Limpiar", "Ordenar", la ciudad). Tambien es el disparador de los menus. La zona tactil mide 40px aunque el texto sea mas bajo. */
export const NightLinkButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function NightLinkButton({ className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn("relative inline-flex shrink-0 items-center gap-2 text-label font-bold text-night-muted transition-colors duration-fast before:absolute before:-inset-y-3 before:inset-x-0 hover:text-pitch disabled:pointer-events-none disabled:opacity-50", RING, className)}
      data-ui="NightLinkButton"
      {...props}
    />
  );
});

/** "← Volver a ...": enlace de regreso de las pantallas de escritorio. Queda FIJO arriba al hacer scroll (sticky) sobre un fondo liso. */
export function NightBackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="sticky top-0 z-sticky bg-night py-3">
      <NightLinkButton onClick={onClick}>
        <ArrowLeft className="size-icon-lg" aria-hidden />
        {label}
      </NightLinkButton>
    </div>
  );
}

// ───────────── Pestanas ─────────────

export interface NightTab<T extends string> { id: T; label: string; count?: number }

/**
 * Pestanas en pildoras sueltas ("Proximas" / "Pasadas", "Yape" / "Manual"): la activa va rellena en negro, las demas en gris, como los chips de filtro.
 * Teclado: flechas, Inicio y Fin mueven la seleccion (solo la activa entra con Tab). `panelId` enlaza cada pestana con el contenido que muestra.
 */
export function NightTabs<T extends string>({ tabs, value, onChange, ariaLabel, panelId }: { tabs: readonly NightTab<T>[]; value: T; onChange: (id: T) => void; ariaLabel: string; panelId?: string }) {
  const base = useId();
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(tabs[next].id);
    document.getElementById(`${base}-${tabs[next].id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={ariaLabel} onKeyDown={move} className="flex flex-wrap gap-2">
      {tabs.map((t) => {
        const on = value === t.id;
        return (
          <button
            key={t.id}
            id={`${base}-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            data-ui="NightTab"
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full px-4 text-label font-bold transition-colors duration-fast",
              RING,
              on ? "bg-pitch text-pitch-on" : "bg-night-high text-night-text hover:bg-night-highest",
            )}
          >
            {t.label}
            {t.count !== undefined && <span className={cn("rounded-full px-2 text-caption", on ? "bg-pitch-on/20" : "bg-night-lowest")}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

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
    ? cn("group flex flex-1 flex-col items-center justify-center gap-1 text-caption font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pitch", active ? "text-night-text" : "text-night-muted")
    : cn(
        // text-nav (18px) es solo del menu lateral de escritorio; la hoja movil usa el texto de cuerpo (16px).
        "flex h-12 items-center gap-3 rounded-full px-3 font-medium text-night-text transition-colors duration-fast hover:bg-night-low",
        variant === "drawer" ? "text-body" : "text-nav",
        RING,
        variant === "side" ? "whitespace-nowrap" : "w-full text-left",
        // Como X/Twitter: el activo solo va en negrita (sin pastilla); el fondo gris queda para el hover.
        active && "font-bold",
      );
  // Menu lateral: el icono activo lleva trazo grueso, igual que el texto en negrita.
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
      className={cn("flex w-full items-center gap-3 rounded-row px-3 py-3 text-left transition-colors duration-fast", RING, active ? "bg-gray-100" : "hover:bg-gray-50")}
    >
      {icon && <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-night-high text-pitch" aria-hidden>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="line-clamp-2 break-words text-body font-bold text-night-text" title={title}>{title}</span>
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
    "flex min-h-14 min-w-0 items-center justify-center gap-2 rounded-lg border px-2 py-3 text-center text-label font-bold transition-colors duration-fast active:scale-95 xl:gap-3",
    "border-night-border bg-night-lowest text-night-text hover:bg-night-low",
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

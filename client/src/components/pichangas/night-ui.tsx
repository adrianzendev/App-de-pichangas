import { LinkButton } from "@/components/ui/link-button";
import { type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { cn } from "@/lib/utils";
import { coverOf } from "@/lib/pichangas";
import { VenueGallery } from "@/components/pichangas/venue-gallery";

// Piezas del tema "Pichanga Black" (jugador). Los colores salen de los tokens night/pitch de index.css.

/** Titulo de pantalla (h1, "Pichangas") o de seccion (h2, "Plantilla"): un solo origen de tamano y peso. */
export function NightHeading({ level = 1, as, className, children }: { level?: 1 | 2; /** Etiqueta distinta de la del nivel (p. ej. un h2 con el estilo de pantalla). */ as?: "h1" | "h2" | "p"; className?: string; children: ReactNode }) {
  const isPage = level !== 2;
  const Tag = as ?? (isPage ? "h1" : "h2");
  return <Tag className={cn(isPage ? "text-heading font-bold text-night-text" : "text-subheading font-semibold text-night-text", className)}>{children}</Tag>;
}

/** Portada de una pichanga: UNA foto de la cancha (la primera) o, si no hay o no carga, la portada por defecto. Es `VenueGallery` con una sola foto: un solo origen para fallback y encuadre. */
export function CoverImage({ venue, alt = "", className }: { venue: { photos?: string[] | null }; alt?: string; className?: string }) {
  return <VenueGallery venue={{ photos: [coverOf(venue)] }} alt={alt} className={className} />;
}

/** Menu desplegable del tema: UN solo estilo para "Ordenar", la ciudad y cualquier lista corta. La opcion elegida va en negrita y se anuncia (`aria-checked`). */
export function NightMenu<T extends string>({ value, options, onSelect, trigger, ariaLabel, testId, align = "end", className }: {
  value: T;
  options: readonly { id: T; label: string }[];
  onSelect: (id: T) => void;
  trigger: ReactNode;
  ariaLabel: string;
  testId?: string;
  align?: "start" | "end";
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <LinkButton aria-label={ariaLabel} className={cn("gap-1", className)} data-testid={testId}>
          {trigger}
        </LinkButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        {options.map((o) => (
          <DropdownMenuItem key={o.id} role="menuitemradio" aria-checked={value === o.id} onSelect={() => onSelect(o.id)} className={cn(value === o.id && "font-semibold")}>{o.label}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Selector de ciudad del feed (no se muestra con una sola ciudad). */
export function CitySelect({ value, cities, onChange, className }: { value: string; cities: string[]; onChange: (city: string) => void; className?: string }) {
  if (cities.length < 2) return null;
  return (
    <NightMenu
      value={value}
      options={cities.map((c) => ({ id: c, label: c }))}
      onSelect={onChange}
      ariaLabel={`Ciudad: ${value}`}
      testId="city-select"
      className={className}
      trigger={<>{value}<ChevronDown className="size-icon-md" aria-hidden /></>}
    />
  );
}

/**
 * Estado vacio o de error: UNA sola fuente. Se centra solo, en horizontal y vertical, en el alto libre de su contenedor
 * (que debe ser `flex flex-col`; en una pantalla, `NightScreen`). Sin alturas ni margenes fijos.
 */
export function NightEmpty({ icon, title, description, action, tone }: { icon: ReactNode; title: string; description?: string; action?: ReactNode; /** "error": se anuncia a los lectores de pantalla (role="alert"). */ tone?: "error" }) {
  return (
    <div role={tone === "error" ? "alert" : undefined} className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="text-night-muted" aria-hidden>{icon}</span>
      <p className="text-body font-semibold text-night-text">{title}</p>
      {description && <p className="text-label text-night-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Ancho de lectura de las pantallas de formulario y detalle (perfil, pase, pago, partido): 672px centrado. Las listas ocupan toda la columna. */
export const PAGE_NARROW = "mx-auto w-full max-w-content";

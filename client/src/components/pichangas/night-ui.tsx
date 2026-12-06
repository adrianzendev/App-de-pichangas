import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NightLinkButton, RING } from "@/components/pichangas/night-controls";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { coverOf } from "@/lib/pichangas";
import { VenueGallery } from "@/components/pichangas/venue-gallery";

// Piezas del tema "Pichanga Black" (jugador). Los colores salen de los tokens night/pitch de index.css.

type BadgeTone = "plain" | "pitch" | "crimson" | "muted" | "accent" | "brand" | "success" | "white";
const BADGE_TONE: Record<BadgeTone, string> = {
  plain: "bg-night-high text-night-text",
  pitch: "bg-pitch/15 text-pitch",
  crimson: "bg-crimson text-crimson-on",
  muted: "bg-night-low text-night-muted",
  accent: "bg-night-highest text-pitch",
  brand: "bg-brand text-brand-on",
  success: "bg-success-bg text-success-fg",
  /** Etiqueta sobre una foto (p. ej. "Nuevo" en la tarjeta): fondo blanco, texto del tema. */
  white: "bg-white text-night-text",
};

/** Pastilla de estado/dato ("Inscrito", "Ultimo cupo", "+2"): una sola fuente. `md` para titulos, `sm` dentro de filas y cabeceras. */
export function NightBadge({ tone = "plain", size = "md", className, children, ...rest }: { tone?: BadgeTone; size?: "sm" | "md"; className?: string; children: ReactNode; "data-testid"?: string }) {
  return (
    <span {...rest} className={cn("rounded-full font-medium", size === "md" ? "px-3 py-1 text-label" : "px-2 py-0.5 text-caption", BADGE_TONE[tone], className)}>
      {children}
    </span>
  );
}

/** Titulo de pantalla (h1, "Pichangas") o de seccion (h2, "Plantilla"): un solo origen de tamano y peso. */
export function NightHeading({ level = 1, className, children }: { level?: 1 | 2; className?: string; children: ReactNode }) {
  return level === 1
    ? <h1 className={cn("text-heading font-bold text-night-text", className)}>{children}</h1>
    : <h2 className={cn("text-subheading font-semibold text-night-text", className)}>{children}</h2>;
}

interface PillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  active?: boolean;
  /** Muestra el pin de ubicacion cuando esta activo (chips de distrito). Apagalo en otros usos. */
  pin?: boolean;
}

// Base unica de las pastillas del tema: mismo estado activo (negro) e inactivo (gris) en las dos escalas.
const PILL_SIZE = {
  md: "h-10 gap-2 px-4 text-label font-bold",
  sm: "relative h-8 gap-2 px-3 text-caption before:absolute before:-inset-y-1 before:inset-x-0 font-bold uppercase",
} as const;

function Pill({ size, active, pin = false, className, children, ...props }: PillProps & { size: keyof typeof PILL_SIZE }) {
  return (
    <button
      type="button"
      data-ui="Pill"
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50",
        PILL_SIZE[size],
        RING,
        active ? "border-transparent bg-pitch text-pitch-on" : "border-transparent bg-night-high text-night-text hover:bg-night-highest",
        className,
      )}
      {...props}
    >
      {active && pin && (size === "md" ? <MapPin className="size-icon-md text-brand" aria-hidden /> : <span className="size-2 rounded-full bg-brand" aria-hidden />)}
      {children}
    </button>
  );
}

/** Chip del tema (posicion, filtro...): redondo; el activo va relleno en negro. `pin` agrega el punto de ubicacion (solo chips de distrito). */
export function NightChip(props: PillProps) {
  return <Pill size="md" {...props} />;
}

/** Filtro rapido (Hoy, Mañana, Fútbol 7...): pastilla chica en mayusculas; tambien es la del filtro activo (con X). `pin` solo en distrito. */
export function QuickPill(props: PillProps) {
  return <Pill size="sm" {...props} />;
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
        <NightLinkButton aria-label={ariaLabel} className={cn("gap-1", className)} data-testid={testId}>
          {trigger}
        </NightLinkButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        {options.map((o) => (
          <DropdownMenuItem key={o.id} role="menuitemradio" aria-checked={value === o.id} onSelect={() => onSelect(o.id)} className={cn(value === o.id && "font-bold")}>{o.label}</DropdownMenuItem>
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

type ButtonVariant = "primary" | "secondary" | "danger";
const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  /** Accion principal: amarillo de marca. */
  primary: "bg-brand text-brand-on hover:bg-brand-strong disabled:hover:bg-brand",
  /** Accion secundaria (Cancelar, Volver, Quitar). */
  secondary: "bg-night-high text-night-text hover:bg-night-highest disabled:hover:bg-night-high",
  /** Accion destructiva (Cerrar sesion, Eliminar): contorno rojo. */
  danger: "border border-night-border bg-transparent text-error-fg hover:bg-error-bg disabled:hover:bg-transparent",
};

interface PitchButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** "sm": 40px y texto de etiqueta, para acciones secundarias dentro de una fila o tarjeta. */
  size?: "md" | "sm";
  /** Muestra un spinner, anuncia aria-busy y bloquea el clic (el texto se mantiene: p. ej. "Guardando…"). */
  isLoading?: boolean;
}

/** Boton del tema: 48px y 16px negrita (size "sm": 40px). variant: primary (amarillo), secondary (gris) o danger (contorno rojo). */
export const PitchButton = forwardRef<HTMLButtonElement, PitchButtonProps>(function PitchButton({ variant = "primary", size = "md", isLoading, disabled, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      data-ui="PitchButton"
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(
        "inline-flex h-12 items-center justify-center gap-2 rounded-full px-5 text-body font-bold transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50",
        RING,
        BUTTON_VARIANT[variant],
        size === "sm" && "h-10 px-4 text-label",
        className,
      )}
      {...props}
    >
      {isLoading && <Spinner size="sm" />}
      {children}
    </button>
  );
});

/** Ancho de lectura de las pantallas de formulario y detalle (perfil, pase, pago, partido): 672px centrado. Las listas ocupan toda la columna. */
export const PAGE_NARROW = "mx-auto w-full max-w-content";

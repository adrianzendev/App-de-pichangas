import * as React from "react";
import { MapPin } from "lucide-react";
import { PRESS, RING } from "@/components/ui/control-styles";
import { cn } from "@/lib/utils";

// Chip UNICO: filtros, opciones y atajos (jugador, host y admin). El activo va relleno en negro; el inactivo en gris.

const SIZE = {
  md: "h-10 gap-2 px-4 text-label",
  /** Filtros rapidos y formularios densos: se ve de 32px y su zona tactil mide 40px. */
  sm: "relative h-8 gap-1 px-3 text-caption before:absolute before:-inset-y-1 before:inset-x-0",
} as const;

export interface ChipProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  /** Seleccionable: lleva `aria-pressed`. Sin `active` es un atajo (accion) y no es un interruptor. */
  active?: boolean;
  size?: keyof typeof SIZE;
  /** Muestra el pin de ubicacion cuando esta activo (chips de distrito). */
  pin?: boolean;
}

export function Chip({ active, size = "md", pin, className, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-medium transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50",
        RING,
        PRESS,
        SIZE[size],
        active ? "bg-pitch text-pitch-on" : "bg-night-high text-night-text hover:bg-night-highest",
        className,
      )}
      data-ui="Chip"
      {...props}
    >
      {active && pin && (size === "md" ? <MapPin className="size-icon-md text-brand" aria-hidden /> : <span className="size-2 rounded-full bg-brand" aria-hidden />)}
      {children}
    </button>
  );
}

/** Fila de chips de una sola opcion (filtros de estado del panel, "Por revisar / Todos"). Se desplaza en horizontal si no entra. */
export function ChipGroup<T extends string>({ options, value, onChange, ariaLabel, size }: { options: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void; ariaLabel?: string; size?: ChipProps["size"] }) {
  return (
    // p-1 -m-1: el anillo de foco de los chips (con separacion) no se recorta por el overflow.
    <div role="group" aria-label={ariaLabel} className="-m-1 flex items-center gap-2 overflow-x-auto p-1 scrollbar-none" data-ui="ChipGroup">
      {options.map((o) => (
        <Chip key={o.id} size={size} active={value === o.id} onClick={() => onChange(o.id)}>{o.label}</Chip>
      ))}
    </div>
  );
}

import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/icon-button";

export interface SeatStepperProps {
  label: string;
  value: number;
  /** Se bloquea "quitar" al llegar aqui. */
  min: number;
  /** Se bloquea "agregar" al llegar aqui. */
  max: number;
  onAdd: () => void;
  onRemove: () => void;
  className?: string;
}

// Selector de cupos (- N +) de la barra de accion del detalle. Comparte la seleccion con los "Disponible" de la plantilla.
export function SeatStepper({ label, value, min, max, onAdd, onRemove, className }: SeatStepperProps) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <span className="text-label font-semibold text-night-muted">{label}</span>
      <div className="flex items-center gap-1" role="group" aria-label={label}>
        <IconButton variant="soft" aria-label="Quitar una entrada" disabled={value <= min} onClick={onRemove}>
          <Minus className="size-icon-md" aria-hidden />
        </IconButton>
        <span className="w-8 text-center text-body font-semibold text-night-text tabular-nums" aria-live="polite">{value}</span>
        <IconButton variant="soft" aria-label="Agregar una entrada" disabled={value >= max} onClick={onAdd}>
          <Plus className="size-icon-md" aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}

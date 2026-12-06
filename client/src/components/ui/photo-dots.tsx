import { cn } from "@/lib/utils";

interface PhotoDotsProps {
  count: number;
  active: number;
  onSelect: (index: number) => void;
  /** Etiqueta del grupo (lectores de pantalla). */
  groupLabel: string;
  /** Etiqueta de cada punto; por defecto "Foto N de M". */
  itemLabel?: (index: number) => string;
  className?: string;
}

/** Puntos de un carrusel de fotos sobre la imagen (galeria de la cancha y portada): una sola fuente para tamano, color y zona tactil. */
export function PhotoDots({ count, active, onSelect, groupLabel, itemLabel, className }: PhotoDotsProps) {
  return (
    <div className={cn("absolute inset-x-0 bottom-0 flex justify-center", className)} role="group" aria-label={groupLabel}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          data-ui="PhotoDots"
          aria-current={i === active ? "true" : undefined}
          aria-label={itemLabel ? itemLabel(i) : `Foto ${i + 1} de ${count}`}
          onClick={(e) => { e.stopPropagation(); onSelect(i); }}
          className="group flex h-10 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {/* Punto de 8px dentro de un boton de 24x40px (zona tactil completa). */}
          <span className={cn("size-2 rounded-full transition-colors duration-fast", i === active ? "bg-white" : "bg-white/50 group-hover:bg-white/80")} />
        </button>
      ))}
    </div>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SplitLayoutProps {
  /** Columna principal (4 de 7 en escritorio). */
  main: ReactNode;
  /** Columna lateral fija al hacer scroll (3 de 7 en escritorio). Sin valor, la principal queda sola. */
  aside?: ReactNode;
  className?: string;
}

/**
 * Rejilla de dos columnas de las pantallas de partido (detalle y pago): contenido a la izquierda y resumen/accion a la derecha.
 * Una sola fuente del ancho: ambas pantallas muestran la columna principal igual de ancha.
 */
export function SplitLayout({ main, aside, className }: SplitLayoutProps) {
  return (
    <div className={cn("grid gap-section-gap lg:grid-cols-7 lg:items-start lg:gap-8", className)}>
      <div className="min-w-0 space-y-section-gap lg:col-span-4">{main}</div>
      {aside && <div className="sticky top-6 min-w-0 space-y-section-gap lg:col-span-3">{aside}</div>}
    </div>
  );
}

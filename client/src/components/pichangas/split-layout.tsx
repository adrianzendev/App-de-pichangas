import type { ReactNode } from "react";
import { PAGE_NARROW } from "@/components/pichangas/night-ui";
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

interface MatchScreenProps extends SplitLayoutProps {
  /** Titulo de la pantalla (h1 por defecto). */
  title: string;
  titleAs?: "h1" | "h2";
  /** Insignias de estado bajo el titulo; si no hay ninguna, la fila no ocupa espacio. */
  badges?: ReactNode;
  /** Contenido debajo de la rejilla (suplentes, etc.). */
  children?: ReactNode;
}

/**
 * Marco de las pantallas de partido de escritorio y movil (detalle y pago): titulo, insignias y rejilla de dos columnas con
 * el mismo relleno y la misma separacion. Una sola fuente: ambas pantallas quedan a la misma altura y ancho.
 */
export function MatchScreen({ title, titleAs: Title = "h1", badges, main, aside, children, className }: MatchScreenProps) {
  return (
    <div className={cn(PAGE_NARROW, "flex-1 space-y-section-gap px-page-h py-4 lg:max-w-none lg:px-0 lg:pb-6", className)}>
      <div className="space-y-2">
        <Title className="text-heading font-bold text-night-text">{title}</Title>
        <div className="flex flex-wrap gap-2 empty:hidden">{badges}</div>
      </div>
      <SplitLayout main={main} aside={aside} />
      {children}
    </div>
  );
}

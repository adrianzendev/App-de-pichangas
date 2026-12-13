import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

// Superficies del jugador y del panel: UN solo origen para el fondo y el radio de tarjetas y cajas.
// - card:  tarjeta blanca sobre el canvas de la app.
// - inset: caja interna dentro de una tarjeta (datos, celdas, resumenes).
export type SurfaceLevel = "card" | "inset";

const LEVEL: Record<SurfaceLevel, string> = {
  card: "rounded-lg bg-night-low",
  inset: "rounded-row bg-night-lowest",
};

/** Clases de una superficie, para elementos que no son un div (li animado, article, details) o que ya llevan su propio cn(). */
export const surfaceClass = (level: SurfaceLevel = "card") => LEVEL[level];

interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  level?: SurfaceLevel;
  as?: "div" | "section" | "article" | "li" | "details";
}

export function Surface({ level = "card", as: Tag = "div", className, ...props }: SurfaceProps) {
  return <Tag className={cn(LEVEL[level], className)} {...props} />;
}

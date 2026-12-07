import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Sobretitulo en mayusculas ("PROXIMO PARTIDO", cabeceras de bloque y de tabla): 12px semibold, gris secundario. */
export function Overline({ as: Tag = "p", className, children }: { as?: "p" | "span" | "h2" | "h3"; className?: string; children: ReactNode }) {
  return (
    <Tag className={cn("text-caption font-semibold uppercase text-night-muted", className)} data-ui="Overline">
      {children}
    </Tag>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Titulo de un item de lista o tarjeta (partido en el feed, entrada en "Mis entradas"): UN solo tamano y peso.
 * `muted` lo apaga (partido finalizado); `truncate` lo corta en una linea.
 */
export function ItemTitle({ as: Tag = "h3", muted, truncate, className, children }: { as?: "h2" | "h3" | "p"; muted?: boolean; truncate?: boolean; className?: string; children: ReactNode }) {
  return (
    <Tag className={cn("text-subheading font-semibold", muted ? "text-night-muted" : "text-night-text", truncate ? "truncate" : "break-words", className)} data-ui="ItemTitle">
      {children}
    </Tag>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Titulo de un item (partido en el feed, entrada en "Mis entradas", fila de chats, regla, cabecera de un chat): 16px semibold.
 * `muted` lo apaga (partido finalizado); `truncate` lo corta en una linea y `lines={2}` en dos.
 * `size="lg"`: 16px en movil y 20px desde escritorio (tarjetas anchas del feed y de Mis entradas, donde 16px queda chico).
 */
export function ItemTitle({ as: Tag = "h3", size = "md", muted, truncate, lines, title, className, children }: { as?: "h2" | "h3" | "p" | "span"; size?: "md" | "lg"; muted?: boolean; truncate?: boolean; lines?: 2; title?: string; className?: string; children: ReactNode }) {
  return (
    <Tag
      title={title}
      className={cn("font-semibold", size === "lg" ? "text-body lg:text-subheading" : "text-body", muted ? "text-night-muted" : "text-night-text", truncate ? "truncate" : lines === 2 ? "line-clamp-2 break-words" : "break-words", className)}
      data-ui="ItemTitle"
    >
      {children}
    </Tag>
  );
}

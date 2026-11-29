import type { ButtonHTMLAttributes } from "react";
import { Ticket } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Boton con forma de entrada (ticket): muescas semicirculares a los lados (clase .ticket-shape de index.css), el icono de
 * entrada a la izquierda y una linea punteada que separa el talon del texto. Se usa para "Ver mi pase".
 */
export function TicketButton({ className, children, ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type">) {
  return (
    <button
      type="button"
      className={cn(
        "ticket-shape inline-flex h-10 shrink-0 items-center gap-3 rounded-sm bg-night-lowest px-5 text-label font-bold uppercase text-night-text transition-colors duration-fast hover:bg-night-high",
        // La mascara de las muescas recorta tambien el anillo de foco: el foco se ve como cambio de color.
        "focus-visible:bg-pitch focus-visible:text-pitch-on focus-visible:outline-none",
        className,
      )}
      {...props}
    >
      <Ticket className="size-icon-md" aria-hidden />
      <span aria-hidden className="h-5 border-l-2 border-dashed border-night-border" />
      {children}
    </button>
  );
}

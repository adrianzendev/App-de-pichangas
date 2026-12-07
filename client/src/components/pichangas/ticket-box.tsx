import { Overline } from "@/components/ui/overline";
import type { FormHTMLAttributes, ReactNode } from "react";
import { surfaceClass } from "@/components/pichangas/surface";
import { cn } from "@/lib/utils";

interface TicketBoxProps extends FormHTMLAttributes<HTMLElement> {
  /** Titulo en mayusculas de la caja (Jugador, Acompañantes...). */
  label?: string;
  /** `form` cuando la caja contiene campos que se guardan juntos (pasa `aria-label`: un form sin nombre no es un landmark). */
  as?: "div" | "form";
  children: ReactNode;
}

/** Caja del pase (jugador, acompañantes, cancha): UN solo contenedor para que todas se vean igual. */
export function TicketBox({ label, as: Tag = "div", className, children, ...props }: TicketBoxProps) {
  return (
    <Tag className={cn("min-w-0 p-4", surfaceClass(), className)} {...props}>
      {label && <Overline as="span" className="block">{label}</Overline>}
      {children}
    </Tag>
  );
}

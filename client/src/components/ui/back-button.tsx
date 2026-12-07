import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";

// Boton "volver" unico de las pantallas de detalle: 40px, solo icono, con aria-label y el foco de botones del sistema.
// No armar `<button><ArrowLeft/></button>` a mano en cada pantalla.
export const BackButton = React.forwardRef<HTMLButtonElement, Omit<React.ComponentProps<"button">, "children">>(
  ({ "aria-label": ariaLabel = "Volver", ...props }, ref) => (
    <IconButton ref={ref} variant="ghost" aria-label={ariaLabel} data-ui="BackButton" {...props}>
      <ArrowLeft className="size-icon-lg" aria-hidden />
    </IconButton>
  )
);
BackButton.displayName = "BackButton";

import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { PitchButton } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";

/**
 * Boton secundario de las pantallas de acceso: blanco con borde (Continuar con Google, Crear cuenta, Iniciar sesión, Ir a iniciar sesión).
 * Una sola pieza para que ninguno quede en el gris de `secondary`; el amarillo es solo para la accion principal.
 */
export const AuthOutlineButton = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<typeof PitchButton>>(function AuthOutlineButton({ className, ...props }, ref) {
  return <PitchButton ref={ref} variant="secondary" className={cn("w-full border border-night-border bg-night-lowest hover:bg-gray-50", className)} {...props} />;
});

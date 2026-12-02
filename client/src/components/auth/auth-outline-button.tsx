import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { PitchButton } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";

/**
 * Boton secundario de las pantallas de acceso: blanco con borde (Crear cuenta, Iniciar sesión, Ir a iniciar sesión).
 * Una sola pieza para que ninguno quede en el gris de `secondary`; el amarillo es solo para la accion principal.
 */
export const AuthOutlineButton = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<typeof PitchButton>>(function AuthOutlineButton({ className, ...props }, ref) {
  return <PitchButton ref={ref} variant="secondary" className={cn("w-full border border-night-border bg-night-lowest hover:bg-gray-50", className)} {...props} />;
});

/** Opcion de metodo de acceso ("Ingresar con email", "Ingresar con Google"): texto centrado y el icono del metodo a su derecha. */
export const AuthMethodButton = forwardRef<HTMLButtonElement, Omit<ComponentPropsWithoutRef<typeof PitchButton>, "children"> & { label: string; icon: ReactNode }>(function AuthMethodButton({ label, icon, ...props }, ref) {
  return (
    <AuthOutlineButton ref={ref} {...props}>
      {label}
      {icon}
    </AuthOutlineButton>
  );
});

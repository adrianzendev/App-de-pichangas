import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { Spinner } from "@/components/ui/spinner"
import { PRESS, RING } from "@/components/ui/control-styles"
import { cn } from "@/lib/utils"

// Boton UNICO de toda la app (jugador, host, admin, acceso y pagina publica). Las pantallas eligen `variant` y `size`;
// no pasan alto, radio, padding ni peso por className (check:button-sizes lo vigila).

const VARIANT = {
  /** Accion principal: relleno amarillo de marca. Una por pantalla. */
  primary: "bg-brand text-brand-on hover:bg-brand-strong",
  /** Accion secundaria con relleno gris (Cancelar, Volver, Quitar). */
  secondary: "bg-night-high text-night-text hover:bg-night-highest",
  /** Accion secundaria con borde, sin relleno (acciones de fila, Copiar, Ingresar). */
  outline: "border border-night-border bg-night-lowest text-night-text hover:bg-gray-50",
  /** Sin fondo: filas de lista y acciones terciarias. */
  ghost: "text-night-text hover:bg-night-low",
  /** Confirmar algo destructivo (Eliminar cuenta en el paso final): relleno rojo. */
  danger: "bg-error text-white hover:opacity-90",
  /** Accion destructiva sin confirmar aun (Cerrar sesion, Eliminar): contorno con texto rojo. */
  "danger-outline": "border border-night-border bg-transparent text-error-fg hover:bg-error-bg",
  /** Enlace con forma de boton: solo texto subrayado al pasar el cursor. */
  link: "text-night-text underline-offset-4 hover:underline",
} as const

const SIZE = {
  /** Accion principal y de formulario: 48px. */
  md: "h-12 px-5 text-body",
  /** Accion secundaria dentro de una fila o tarjeta: 40px. */
  sm: "h-10 px-4 text-label",
  /** Tablas y filas densas: se ve de 32px y su zona tactil mide 40px. */
  xs: "relative h-8 px-3 text-caption before:absolute before:-inset-y-1 before:inset-x-0",
} as const

export type ButtonVariant = keyof typeof VARIANT
export type ButtonSize = keyof typeof SIZE

/** Clases de un boton, para piezas que no pueden usar el componente (accion de un AlertDialog o de un toast). */
export function buttonVariants({ variant = "primary", size = "md" }: { variant?: ButtonVariant; size?: ButtonSize } = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-fast disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    RING,
    PRESS,
    VARIANT[variant],
    variant === "link" ? "h-auto px-0" : SIZE[size],
  )
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Renderiza el hijo (un <a> o <Link>) con el estilo del boton. */
  asChild?: boolean
  /** Muestra un spinner, anuncia aria-busy y bloquea el clic (el texto se mantiene: p. ej. "Guardando…"). */
  isLoading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, disabled, children, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        data-ui="Button"
        {...props}
      >
        {asChild ? children : (
          <>
            {isLoading && <Spinner size="sm" />}
            {children}
          </>
        )}
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button }

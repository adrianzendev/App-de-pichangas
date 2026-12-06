import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-label font-medium transition duration-fast active:scale-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary-600 text-white hover:bg-primary-700",
        secondary: "bg-white text-primary-600 border border-primary-600 hover:bg-gray-50",
        destructive: "bg-error text-white hover:opacity-90",
        // Accion peligrosa secundaria (Eliminar cuenta, Eliminar en un detalle): sin relleno en reposo; al pasar el cursor, fondo rojo suave.
        "destructive-outline": "border border-error text-error-fg hover:bg-error-bg",
        ghost: "hover:bg-gray-100 text-gray-700",
        outline: "border border-field bg-white hover:bg-gray-50 text-gray-900",
        link: "text-primary-600 underline-offset-4 hover:text-primary-700 hover:underline",
        // Tema Pichanga Black (jugador, /play): verde electrico sobre fondo oscuro. Radio md (12px), igual que PitchButton, las tarjetas y las filas.
        pitch: "rounded-full bg-brand font-bold text-brand-on hover:bg-brand-strong focus-visible:ring-pitch focus-visible:ring-offset-night-container",
        // Tema Pichanga Black, accion secundaria: solo borde y texto en el acento (sin relleno). Sin relleno tampoco al estar activo: con aria-pressed el borde se engrosa (1px extra por dentro, sin mover el diseño) y lleva check.
        // Tema Pichanga Black, accion de salida o peligro (Cerrar sesion): solo borde y texto en el rojo del tema (crimson).
        // Tema Pichanga Black, accion secundaria con relleno suave (Partido cancelado, Salir de suplentes).
        "night-secondary": "rounded-full bg-night-highest font-bold text-night-text hover:bg-night-high focus-visible:ring-pitch focus-visible:ring-offset-night",
        "crimson-outline": "rounded-full border border-crimson bg-transparent font-bold text-crimson hover:bg-crimson/10 focus-visible:ring-crimson focus-visible:ring-offset-night",
        // Estilo plano: accion secundaria con relleno negro (Unirme).
        "pitch-solid": "rounded-full bg-pitch font-bold text-pitch-on hover:bg-pitch-strong focus-visible:ring-pitch focus-visible:ring-offset-night-low",
        "pitch-outline": "rounded-full border border-pitch bg-transparent font-bold text-pitch hover:bg-pitch/5 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-pitch focus-visible:ring-pitch focus-visible:ring-offset-night-container",
      },
      size: {
        default: "h-11 px-5 py-3",
        xs: "h-10 px-3",
        // Accion dentro de una fila de lista (p. ej. "Separar ahora" en la plantilla): 32px, texto de 12px.
        compact: "relative h-8 px-3 text-caption before:absolute before:-inset-y-1 before:inset-x-0",
        sm: "h-10 px-4 py-2",
        touch: "h-10 px-3",
        lg: "h-12 px-6 py-3",
        xl: "h-14 px-6 py-3 text-base",
        // Accion principal del menu de escritorio (estilo X, "Postear"): 56px de alto, texto de 16px en negrita.
        xxl: "h-14 px-6 py-3 text-body font-bold",
        icon: "h-10 w-10",
        "icon-sm": "h-10 w-10 p-0",
        // Solo icono, de 20px (cabeceras, volver, chat, menus): el resto de tamanos lo deja en 16px.
        "icon-lg": "h-10 w-10 p-0 [&_svg]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  isLoading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        data-ui="Button"
        {...props}
      >
        {asChild ? children : (
          <>
            {isLoading && <Loader2 className="animate-spin" />}
            {children}
          </>
        )}
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }

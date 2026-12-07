import * as React from "react"
import { PRESS, RING } from "@/components/ui/control-styles"
import { cn } from "@/lib/utils"

const VARIANT = {
  /** Sobre la pagina: fondo gris suave con hover. */
  surface: "bg-night-low text-night-text hover:bg-night-high disabled:hover:bg-night-low",
  /** Un escalon mas fuerte (selector de cupos). */
  soft: "bg-night-highest text-night-text hover:bg-night-high disabled:hover:bg-night-highest",
  /** Accion principal (enviar): amarillo de marca. */
  primary: "bg-brand text-brand-on hover:bg-brand-strong disabled:hover:bg-brand",
  /** Sin fondo (volver, avatar de la cabecera, mostrar contrasena). */
  ghost: "text-night-text hover:bg-night-low disabled:hover:bg-transparent",
} as const

// `sm` se ve de 32px pero su zona tactil mide 48px (before:-inset-2). `lg` (48px) acompana a un campo de 48px.
const SIZE = { sm: "size-8 before:absolute before:-inset-2", md: "size-10", lg: "size-12" } as const

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT
  size?: keyof typeof SIZE
  /** Obligatorio: un boton de solo icono no tiene texto. */
  "aria-label": string
}

/** Boton redondo de solo icono (volver, enviar, quitar/agregar un cupo, menu, filtros). */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ variant = "surface", size = "md", className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full transition-colors duration-fast disabled:pointer-events-none disabled:opacity-50", RING, PRESS, VARIANT[variant], SIZE[size], className)}
      data-ui="IconButton"
      {...props}
    />
  )
})

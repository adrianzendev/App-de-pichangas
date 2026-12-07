import * as React from "react"
import { cn } from "@/lib/utils"

// Pastilla de estado o dato ("Inscrito", "Lleno", "+2", "Por revisar"): UNA sola en toda la app (jugador, host y admin).
// No es clicable: para filtros y atajos usar `Chip`.

const VARIANT = {
  /** Dato neutro (por defecto). */
  neutral: "bg-night-high text-night-text",
  /** Secundario, apagado (Finalizado). */
  muted: "bg-night-low text-night-muted",
  /** Destacado en negro. */
  dark: "bg-pitch text-pitch-on",
  /** Acento de marca (Anfitrion, contador). */
  brand: "bg-brand text-brand-on",
  /** Exito o confirmado (Inscrito, Aprobado). */
  success: "bg-success-bg text-success-fg",
  /** Error o cancelado (Cancelado, Rechazado). */
  danger: "bg-error-bg text-error-strong",
  /** Informativo o pendiente (Por revisar). */
  info: "bg-info-bg text-info-fg",
  /** Con borde, sin relleno. */
  outline: "border border-night-border bg-white text-night-text",
  /** Sobre una foto (Nuevo en la portada). */
  white: "bg-white text-night-text",
} as const

const SIZE = { md: "px-3 py-1 text-label", sm: "px-2 py-0.5 text-caption" } as const

export type BadgeVariant = keyof typeof VARIANT

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  /** `md` en titulos y tarjetas; `sm` dentro de filas, tablas y cabeceras. */
  size?: keyof typeof SIZE
}

export function Badge({ variant = "neutral", size = "md", className, ...props }: BadgeProps) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full font-medium", SIZE[size], VARIANT[variant], className)} data-ui="Badge" {...props} />
}

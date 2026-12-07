import * as React from "react"
import { FIELD_BASE, FIELD_FOCUS, FIELD_INVALID } from "@/components/ui/control-styles"
import { cn } from "@/lib/utils"

// Las clases de estado de campo viven en control-styles (fuente unica); se re-exportan aqui por compatibilidad.
export { FIELD_PLACEHOLDER, FIELD_COMPLETE, FIELD_ERROR } from "./control-styles"

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** "control" = radio de campo (12px); "pill" = redondo (chat, buscador). */
  shape?: "control" | "pill"
}

/** Campo de texto unico: 48px, borde gris, foco negro y error con `aria-invalid` (lo pone `Field`). */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({ shape = "control", className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(FIELD_BASE, "h-field px-4", FIELD_FOCUS, FIELD_INVALID, "read-only:bg-gray-50", shape === "pill" && "rounded-full", className)}
      data-ui="Input"
      {...props}
    />
  )
})

import * as React from "react"
import { RING } from "@/components/ui/control-styles"
import { cn } from "@/lib/utils"

/** Casilla nativa con el color de acento. Para una casilla con texto usar `CheckboxField` (la zona tactil la da la etiqueta). */
export const Checkbox = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">>(function Checkbox({ className, ...props }, ref) {
  return <input ref={ref} type="checkbox" className={cn("size-4 shrink-0 accent-pitch", RING, className)} data-ui="Checkbox" {...props} />
})

/** Casilla con su texto: toda la fila (40px de alto) marca y desmarca. */
export const CheckboxField = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { label: React.ReactNode }>(function CheckboxField({ label, className, ...props }, ref) {
  return (
    <label className={cn("flex min-h-10 cursor-pointer items-center gap-3 text-body text-night-text", className)} data-ui="CheckboxField">
      <Checkbox ref={ref} {...props} />
      {label}
    </label>
  )
})

import * as React from "react"
import { FIELD_BASE, FIELD_FOCUS, FIELD_INVALID } from "@/components/ui/control-styles"
import { cn } from "@/lib/utils"

/** Area de texto unica: mismo borde, foco y error que `Input`; alto minimo del token `min-h-textarea`. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(FIELD_BASE, "min-h-textarea px-4 py-3", FIELD_FOCUS, FIELD_INVALID, className)} data-ui="Textarea" {...props} />
})

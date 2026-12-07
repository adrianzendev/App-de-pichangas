import * as React from "react"

import { cn } from "@/lib/utils"

// Las clases de estado de campo viven en control-styles (fuente unica); se re-exportan aqui por compatibilidad.
export { FIELD_PLACEHOLDER, FIELD_COMPLETE, FIELD_ERROR } from "./control-styles"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-field w-full rounded-control border border-field bg-white px-4 py-3 text-base text-gray-900 placeholder:text-placeholder transition-colors focus-visible:outline-none focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-100 aria-[invalid=true]:border-error aria-[invalid=true]:focus-visible:border-error aria-[invalid=true]:focus-visible:ring-error-bg read-only:bg-gray-50 read-only:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        data-ui="Input"
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }

import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Mensaje de error de TODA la app (bajo un campo o sobre un formulario): texto pequeño en rojo con icono, sin caja ni negrita. */
export const FieldError = forwardRef<HTMLParagraphElement, ComponentPropsWithoutRef<"p">>(function FieldError({ className, children, ...props }, ref) {
  return (
    <p ref={ref} role="alert" className={cn("flex items-center gap-2 text-caption text-error-fg", className)} {...props}>
      <CircleAlert className="size-icon-sm shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
});

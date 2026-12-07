import { forwardRef, type ButtonHTMLAttributes } from "react";
import { ArrowLeft } from "lucide-react";
import { RING } from "@/components/ui/control-styles";
import { cn } from "@/lib/utils";

/** Accion de texto sin caja ("Limpiar", "Ordenar", la ciudad). Tambien es el disparador de los menus. La zona tactil mide 40px aunque el texto sea mas bajo. */
export const LinkButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function LinkButton({ className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn("relative inline-flex shrink-0 items-center gap-2 text-label font-semibold text-night-muted transition-colors duration-fast before:absolute before:-inset-y-3 before:inset-x-0 hover:text-pitch disabled:pointer-events-none disabled:opacity-50", RING, className)}
      data-ui="LinkButton"
      {...props}
    />
  );
});

/** "← Volver a ...": enlace de regreso de las pantallas de escritorio. Queda FIJO arriba al hacer scroll (sticky) sobre un fondo liso. */
export function BackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="sticky top-0 z-sticky bg-night py-3" data-ui="BackLink">
      <LinkButton onClick={onClick}>
        <ArrowLeft className="size-icon-lg" aria-hidden />
        {label}
      </LinkButton>
    </div>
  );
}

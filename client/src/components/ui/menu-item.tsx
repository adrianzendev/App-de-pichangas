import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MenuItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  icon: LucideIcon;
  /** Accion destructiva (cerrar sesion): se separa del resto y va en `error-fg`. */
  danger?: boolean;
}

// Fila de un menu emergente propio (el de cuenta): icono + texto, sin relleno al pasar el mouse (solo subrayado).
// UNA sola pieza: no armar <button role="menuitem"> a mano.
export function MenuItem({ icon: Icon, danger, className, children, ...props }: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      data-ui="MenuItem"
      className={cn(
        "flex h-menu-row w-full items-center gap-3 rounded-md px-3 text-left text-body font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        "underline-offset-4 hover:underline",
        danger ? "mt-2 text-error-fg hover:text-error-strong" : "text-gray-900",
        className,
      )}
      {...props}
    >
      <Icon className="size-icon-lg shrink-0" aria-hidden />
      {children}
    </button>
  );
}

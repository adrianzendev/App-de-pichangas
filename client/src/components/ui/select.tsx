"use client"

import * as React from "react"
import * as SelectPrimitive from "@radix-ui/react-select"
import { ChevronDown, ChevronUp } from "lucide-react"

import { cn } from "@/lib/utils"
import { FIELD_BASE, FIELD_FOCUS, FIELD_INVALID } from "@/components/ui/control-styles"
import { menuItemClass, menuPanelClass } from "@/components/ui/menu-styles"

const Select = SelectPrimitive.Root

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      // Mismas medidas y estados que `Input` (FIELD_BASE, foco y error de control-styles).
      FIELD_BASE, FIELD_FOCUS, FIELD_INVALID, "group flex h-field items-center justify-between px-4 text-left hover:bg-gray-50 data-[placeholder]:text-placeholder disabled:hover:bg-white [&>span]:line-clamp-1",
      className
    )}
    data-ui="Select"
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="size-icon-md shrink-0 text-gray-700 transition-transform duration-200 group-data-[state=open]:rotate-180" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    data-ui="SelectScrollUpButton"
    className={cn(
      "flex cursor-default items-center justify-center py-1",
      className
    )}
    {...props}
  >
    <ChevronUp className="size-icon-md" />
  </SelectPrimitive.ScrollUpButton>
))
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    data-ui="SelectScrollDownButton"
    className={cn(
      "flex cursor-default items-center justify-center py-1",
      className
    )}
    {...props}
  >
    <ChevronDown className="size-icon-md" />
  </SelectPrimitive.ScrollDownButton>
))
SelectScrollDownButton.displayName =
  SelectPrimitive.ScrollDownButton.displayName

// Altura que ocupa la barra inferior movil (la publica BottomNavigation en --bottom-nav-height; 0 en escritorio o sin barra).
// Radix solo acepta px en collisionPadding.
function bottomNavHeight(): number {
  if (typeof document === "undefined") return 0;
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bottom-nav-height")) || 0;
}

// El menu abre SIEMPRE hacia abajo (side="bottom", sin avoidCollisions): Radix ya no lo voltea hacia arriba tapando las
// etiquetas del formulario. La lista se ajusta al espacio libre (max-h-radix-select) descontando la barra inferior, con un
// minimo (min-h-select) para que siga siendo usable cuando el campo esta muy abajo. Quien necesite el comportamiento
// anterior pasa avoidCollisions. z-toast queda por encima de la barra inferior (z-sticky) y de los modales.
const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", side = "bottom", avoidCollisions = false, collisionPadding, ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      side={side}
      avoidCollisions={avoidCollisions}
      collisionPadding={collisionPadding ?? { top: 8, right: 8, left: 8, bottom: bottomNavHeight() + 8 }}
      className={cn(
        menuPanelClass,
        // Alto minimo solo con mas de 3 opciones: con 2 o 3 dejaba un hueco vacio bajo la ultima.
        React.Children.count(children) > 3 && "min-h-select",
        "relative z-toast max-h-radix-select min-w-menu overflow-y-auto overflow-x-hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-radix-select",
        position === "popper" &&
          "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
        className
      )}
      position={position}
      {...props}
    >
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
        className={cn(
          "p-1",
          position === "popper" &&
            "h-radix-select-trigger w-full min-w-radix-select-trigger"
        )}
      >
        {children}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
))
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("py-1.5 pl-3 pr-2 text-label font-semibold", className)}
    {...props}
  />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  // Sin check de seleccion: la opcion elegida se distingue por el peso (`font-medium`) y el campo muestra su valor.
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      menuItemClass,
      "w-full py-2 pl-3 pr-2 text-base data-[state=checked]:font-medium",
      className
    )}
    {...props}
  >
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
))
SelectSeparator.displayName = SelectPrimitive.Separator.displayName

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
}

/** Desplegable con lista de opciones y la API de un <select>: `onChange(e)` con `e.target.value`. Va dentro de `Field`. */
export function SelectField({ options, placeholder, value, onChange, id, disabled, className, ...aria }: {
  options: { value: string; label: string }[]
  placeholder?: string
  value?: string
  onChange?: (event: { target: { value: string } }) => void
  id?: string
  disabled?: boolean
  className?: string
  "aria-invalid"?: boolean | "true" | "false"
  "aria-describedby"?: string
  "aria-required"?: boolean | "true" | "false"
}) {
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange?.({ target: { value: v } })} disabled={disabled}>
      <SelectTrigger id={id} {...aria} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

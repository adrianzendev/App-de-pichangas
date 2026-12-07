import type { ReactNode } from "react";
import { GoalkeeperIcon } from "@/components/pichangas/goalkeeper-icon";
import { AvatarBadge } from "@/components/pichangas/host-avatar";
import { motion, useReducedMotion } from "framer-motion";
import { UserAvatar } from "@/components/ui/user-avatar";
import { RING } from "@/components/pichangas/night-controls";
import { cn } from "@/lib/utils";

export interface PlayerRowProps {
  /** Numero de cupo (1 = primero en anotarse). */
  number?: number;
  name: string;
  avatar?: string | null;
  isMe?: boolean;
  /** Cupo libre ("tu lugar"): sin avatar ni circulo, solo el numero, el texto y la accion. */
  placeholder?: boolean;
  /** Resalta la fila (cupo libre / tu lugar): texto en negrita. */
  highlight?: boolean;
  /** Texto atenuado (acompañante: ocupa cupo pero no tiene cuenta). */
  muted?: boolean;
  /** Cupo libre sin marcar ("Disponible"): contorno punteado y texto gris de peso normal, mas callado que las filas ocupadas. */
  empty?: boolean;
  /** Acompañante o invitado: en lugar de avatar lleva el ícono de invitado. */
  guest?: boolean;
  /** Accion al final de la fila (ej. "Separar ahora"). */
  action?: ReactNode;
  /** Fila seleccionable (cupo libre): tocar cualquier parte de la fila la marca o desmarca. */
  onSelect?: () => void;
  /** Marcada (solo con `onSelect`): sin icono; se nota por el nombre ("Invitado" o el mio) y se anuncia con aria-pressed. */
  selected?: boolean;
  /** Fila seleccionable pero bloqueada (ocupado o maximo alcanzado): sigue enfocable y se anuncia con aria-disabled, sin accion. */
  disabled?: boolean;
  /** Guardameta (arquero): el guante va en una insignia amarilla sobre el avatar, como el pito del anfitrion. */
  goalkeeper?: boolean;
  /** Posicion en la lista: escalona la entrada de las filas. */
  index?: number;
  className?: string;
  title?: string;
}

/** Avatar de un invitado sin foto: silueta gris sobre fondo claro, como el de "sin foto de perfil" de las redes sociales. */
export function GuestAvatar({ className = "size-8" }: { className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-night-highest", className)} aria-hidden>
      <svg viewBox="0 0 32 32" className="h-full w-full text-night-outline" fill="currentColor">
        <circle cx="16" cy="12.5" r="5.5" />
        <path d="M5 32c0-6.6 4.9-11 11-11s11 4.4 11 11z" />
      </svg>
    </span>
  );
}

// Fila de jugador de la plantilla. La usan el detalle (confirmados, suplentes y el cupo libre) para que todas
// las filas midan y se lean igual. Una fila seleccionable lleva un <button> dentro del <li> (no role=button en el <li>).
export function PlayerRow({ number, name, avatar, isMe, placeholder, highlight, muted, empty, guest, action, index = 0, onSelect, selected, disabled, goalkeeper, className, title }: PlayerRowProps) {
  const reduce = useReducedMotion();
  const content = (
    <>
      {/* El cupo libre no lleva numero, pero reserva el ancho para alinear con las demas filas. */}
      <span className="w-4 shrink-0 text-right text-label font-semibold text-night-muted tabular-nums">{number ?? ""}</span>
      {guest && <GuestAvatar />}
      {!placeholder && !guest && (
        <span className="relative shrink-0">
          <UserAvatar name={name} avatar={avatar} size="sm" />
          {goalkeeper && <AvatarBadge><GoalkeeperIcon className="size-icon-sm text-brand-on" /></AvatarBadge>}
        </span>
      )}
      <span className={cn("min-w-0 flex-1 truncate text-label", empty ? "text-night-muted" : highlight ? "font-semibold text-night-text" : muted ? "text-night-muted" : "text-night-text")}>
        {isMe ? `${name} (tú)` : name}
      </span>
      {action && (
        // El badge entra con un rebote escalonado por fila. Con "reducir movimiento" no se anima.
        <motion.span
          className="inline-flex shrink-0"
          initial={reduce ? false : { opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.15 + Math.min(index, 14) * 0.04 }}
        >
          {action}
        </motion.span>
      )}
    </>
  );
  const rowClass = "flex h-12 w-full items-center gap-3 px-2";
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 14) * 0.03, ease: "easeOut" }}
      className={cn(
        // Contorno sin fondo: todas las filas iguales (la marcada no cambia de borde ni lleva check).
        // Todas con borde de 1px (mismo alto); el cupo libre lo lleva punteado.
        "rounded-lg border border-night-border bg-transparent",
        empty && "border-dashed",
        onSelect && !disabled && "transition-colors duration-fast hover:bg-night-low",
        className,
      )}
    >
      {onSelect ? (
        <button
          type="button"
          title={title}
          aria-pressed={!!selected}
          aria-disabled={disabled || undefined}
          onClick={() => { if (!disabled) onSelect(); }}
          className={cn(rowClass, "select-none rounded-lg text-left", RING, disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer")}
        >
          {content}
        </button>
      ) : (
        <div title={title} className={rowClass}>{content}</div>
      )}
    </motion.li>
  );
}

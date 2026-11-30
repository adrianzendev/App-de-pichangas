import type { ReactNode } from "react";
import { GoalkeeperIcon } from "@/components/pichangas/goalkeeper-icon";
import { AvatarBadge } from "@/components/pichangas/host-avatar";
import { surfaceClass } from "@/components/pichangas/surface";
import { motion, useReducedMotion } from "framer-motion";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";

export interface PlayerRowProps {
  /** Numero de cupo (1 = primero en anotarse). */
  number?: number;
  name: string;
  avatar?: string | null;
  isMe?: boolean;
  /** Cupo libre ("tu lugar"): sin avatar ni circulo, solo el numero, el texto y la accion. */
  placeholder?: boolean;
  /** Texto en verde electrico (cupo libre / tu lugar). */
  highlight?: boolean;
  /** Texto atenuado (acompañante: ocupa cupo pero no tiene cuenta). */
  muted?: boolean;
  /** Acompañante o invitado: en lugar de avatar lleva el ícono de invitado. */
  guest?: boolean;
  /** Accion al final de la fila (ej. "Separar ahora"). */
  action?: ReactNode;
  /** Fila seleccionable (cupo libre): tocar cualquier parte de la fila la marca o desmarca. */
  onSelect?: () => void;
  /** Marcada (solo con `onSelect`). */
  selected?: boolean;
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
// las filas midan y se lean igual.
export function PlayerRow({ number, name, avatar, isMe, placeholder, highlight, muted, guest, action, index = 0, onSelect, selected, goalkeeper, className, title }: PlayerRowProps) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 14) * 0.03, ease: "easeOut" }}
      className={cn(
        surfaceClass(), "flex h-12 items-center gap-3 px-2",
        onSelect && "cursor-pointer select-none transition-colors duration-fast hover:bg-pitch/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch",
        selected && "bg-night-high",
        className,
      )}
      title={title}
      {...(onSelect ? {
        role: "button", tabIndex: 0, "aria-pressed": !!selected, onClick: onSelect,
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); } },
      } : {})}
    >
      {/* El cupo libre no lleva numero, pero reserva el ancho para alinear con las demas filas. */}
      <span className="w-4 shrink-0 text-right text-label font-bold text-night-muted tabular-nums">{number ?? ""}</span>
      {guest && <GuestAvatar />}
      {!placeholder && !guest && (
        <span className="relative shrink-0">
          <UserAvatar name={name} avatar={avatar} size="sm" />
          {goalkeeper && <AvatarBadge><GoalkeeperIcon className="size-3 text-brand-on" /></AvatarBadge>}
        </span>
      )}
      <span className={cn("min-w-0 flex-1 truncate text-label", highlight ? "text-pitch" : muted ? "text-night-muted" : "text-night-text")}>
        {isMe ? `${name} (tú)` : name}
      </span>
      {action && (
        // El boton rebota al entrar (escalonado por fila) y responde al mouse y al toque. El hover y el toque se mantienen
        // aun con "reducir movimiento": son un cambio de tamano corto, no un desplazamiento.
        <motion.div
          className="shrink-0"
          initial={reduce ? false : { opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.15 + Math.min(index, 14) * 0.04 }}
          whileHover={{ scale: 1.1, transition: { type: "spring", stiffness: 500, damping: 15 } }}
          whileTap={{ scale: 0.9 }}
        >
          {action}
        </motion.div>
      )}
    </motion.li>
  );
}

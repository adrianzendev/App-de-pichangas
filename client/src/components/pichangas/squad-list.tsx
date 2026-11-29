import { NightBadge } from "@/components/pichangas/night-ui";
import { isGoalkeeper } from "@/components/pichangas/goalkeeper-icon";
import { HoldCountdown } from "@/components/pichangas/hold-countdown";
import { PlayerRow } from "@/components/pichangas/player-row";
import { cn } from "@/lib/utils";
import type { MatchPlayer } from "@/lib/pichangas";

export interface SquadListProps {
  /** Jugadores confirmados, sin el organizador (tiene su propia ficha). */
  players: MatchPlayer[];
  /** Numero de cupo de cada jugador (los invitados ocupan entradas extra). */
  seatOf: number[];
  /** Primer numero de cupo libre. */
  nextSeat: number;
  maxPlayers: number;
  confirmedCount: number;
  /** Cupos libres. */
  left: number;
  currentUserId?: string;
  /** Partido cancelado o terminado: no se muestran cupos libres. */
  cancelled?: boolean;
  /** Puede tomar cupos (no anotado, o anotado sin pagar): cada cupo libre se marca tocando la fila. */
  canJoin?: boolean;
  /** Indices (0 = primer cupo libre) de los cupos libres marcados; se pueden marcar varios. */
  selected?: number[];
  /** Mi cupo (y los de mis acompañantes) esta reservado sin pagar: se paga junto con los marcados, asi que se ve marcado igual. */
  mineHeld?: boolean;
  onToggle?: (freeIndex: number) => void;
  /** Quita un invitado de mi reserva sin pagar (clic en una de sus filas marcadas). */
  onRemoveGuest?: () => void;
  /** Se llego al maximo de cupos: los libres sin marcar quedan deshabilitados. */
  limitReached?: boolean;
  busy?: boolean;
  className?: string;
}

// Bloque "Plantilla": titulo + contador, filas de jugadores, cupos libres y "Faltan N jugadores".
export function SquadList({
  players, seatOf, nextSeat, maxPlayers, confirmedCount, left, currentUserId,
  cancelled, canJoin, selected = [], mineHeld, onToggle, onRemoveGuest, limitReached, busy, className,
}: SquadListProps) {
  const freeCount = cancelled ? 0 : left;
  // Posicion de cada fila en la lista (para escalonar la animacion): los acompañantes tambien cuentan.
  const rowIndex = (i: number) => seatOf[i] - 1;
  return (
    <section className={cn("space-y-4", className)} aria-label="Plantilla">
      <div className="flex items-baseline justify-between">
        <h2 className="text-subheading font-bold uppercase text-night-text">Plantilla</h2>
        <p className="text-label font-bold text-night-text">{confirmedCount} de {maxPlayers}</p>
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {players.flatMap((p, i) => {
          // Mis cupos reservados (el mio y los de mis acompañantes) se pagan juntos con los marcados: mismo texto y mismo boton.
          // `mine` = mi fila base esta sin pagar; `pend` = entradas extra de una compra adicional (mi inscripcion ya esta pagada).
          const isMe = p.userId === currentUserId;
          const mine = !!mineHeld && isMe && !p.paid;
          const pend = !!mineHeld && isMe && p.paid ? (p.pendingSeats ?? 0) : 0;
          // Estado de pago de la fila (y de sus acompañantes: pagan juntos): Pagado, o Reservado con la cuenta regresiva del plazo.
          const payBadge = p.paid
            ? <NightBadge tone="brand" size="sm">Inscrito</NightBadge>
            : p.receiptStatus === "pending" ? <NightBadge tone="muted" size="sm">En verificación</NightBadge>
            : p.holdExpiresAt ? <NightBadge tone="muted" size="sm">Reservado · <HoldCountdown iso={p.holdExpiresAt} /></NightBadge> : undefined;
          return [
            <PlayerRow
              key={p.userId}
              name={p.name}
              avatar={p.avatar}
              isMe={p.userId === currentUserId}
              goalkeeper={isGoalkeeper(p.position)}
              number={seatOf[i]}
              index={rowIndex(i)}
              highlight={mine}
              selected={mine}
              action={mine ? undefined : payBadge}
            />,
            // Cada acompañante ocupa un cupo propio: sin su fila la numeracion saltaria (3 -> 9) y parecerian jugadores perdidos.
            ...Array.from({ length: p.guests }, (_, g) => {
              const held = mine || (pend > 0 && g >= p.guests - pend);
              return (
              <PlayerRow
                key={`${p.userId}-guest-${g}`}
                name={p.guestNames?.[g]?.trim() || "Invitado"}
                placeholder
                guest
                muted
                highlight={held}
                selected={held}
                // Mi reserva sin pagar (o los entradas extra de una compra adicional): un clic en un invitado marcado lo quita.
                onSelect={held && onRemoveGuest && !busy ? onRemoveGuest : undefined}
                title={held && onRemoveGuest ? "Quitar invitado" : undefined}
                number={seatOf[i] + g + 1}
                index={rowIndex(i) + g + 1}
                action={held ? undefined : payBadge}
              />
              );
            }),
          ];
        })}
        {/* Todos los cupos libres son iguales: si puedes tomar cupos, cada uno se marca tocando la fila (varios a la vez). */}
        {Array.from({ length: freeCount }, (_, i) => {
          const showJoin = !!canJoin;
          const picked = selected.includes(i);
          const blocked = !!limitReached && !picked;
          return (
            <PlayerRow
              key={`free-${i}`}
              number={nextSeat + i}
              index={nextSeat - 1 + i}
              name={picked ? "Reservar" : "Disponible"}
              placeholder
              highlight={showJoin}
              onSelect={showJoin && !busy && !blocked ? () => onToggle?.(i) : undefined}
              className={blocked ? "opacity-60" : undefined}
              title={blocked ? "Máximo de entradas por persona" : undefined}
              selected={picked}
              // Sin boton ni etiqueta: la fila entera es el control (role=button, aria-pressed, Enter/Espacio). Al marcarla, su texto pasa a "Reservar".
            />
          );
        })}
      </ul>
    </section>
  );
}

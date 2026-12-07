import { NightBadge } from "@/components/pichangas/night-ui";
import { InfoTitle } from "@/components/pichangas/detail-cards";
import { isGoalkeeper } from "@/components/pichangas/goalkeeper-icon";
import { HoldCountdown } from "@/components/pichangas/hold-countdown";
import { PlayerRow } from "@/components/pichangas/player-row";
import { cn } from "@/lib/utils";
import type { MatchPlayer } from "@/lib/pichangas";
import { pendingExtra } from "@/lib/squad";
import { pluralizeEs } from "@/lib/pluralize";

export interface SquadListProps {
  /** Jugadores confirmados, sin el organizador (tiene su propia ficha). */
  players: MatchPlayer[];
  /** Numero de cupo de cada jugador (los invitados ocupan entradas extra). */
  seatOf: number[];
  /** Primer numero de cupo libre. */
  nextSeat: number;
  /** Cupos libres. */
  left: number;
  currentUserId?: string;
  /** Mi nombre y foto: la primera entrada que marco (si aun no estoy en la plantilla) aparece como mia; las demas, como invitados. */
  me?: { name: string; avatar?: string | null };
  /** Partido cancelado o terminado: no se muestran cupos libres. */
  cancelled?: boolean;
  /** Puede tomar cupos (no anotado, o anotado sin pagar): cada cupo libre se marca tocando la fila. */
  canJoin?: boolean;
  /** Indices (0 = primer cupo libre) de los cupos libres marcados; se pueden marcar varios. */
  selected?: number[];
  /** Plazo (ISO) de pago de las entradas que marque: se muestra como cuenta regresiva en cada fila marcada. */
  selectionDeadline?: string | null;
  /** Mi cupo (y los de mis acompañantes) esta reservado sin pagar: se paga junto con los marcados, asi que se ve marcado igual. */
  mineHeld?: boolean;
  /** Pago en verificacion: entradas que ya cubre el comprobante enviado (no se pueden quitar); las posteriores si. */
  coveredSeats?: number;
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
  players, seatOf, nextSeat, left, currentUserId, me, selectionDeadline,
  cancelled, canJoin, selected = [], mineHeld, coveredSeats, onToggle, onRemoveGuest, limitReached, busy, className,
}: SquadListProps) {
  const freeCount = cancelled ? 0 : left;
  // Posicion de cada fila en la lista (para escalonar la animacion): los acompañantes tambien cuentan.
  const rowIndex = (i: number) => seatOf[i] - 1;
  const baseTotal = players.reduce((n, p) => n + 1 + p.guests - pendingExtra(p), 0);
  const iAmIn = players.some((p) => p.userId === currentUserId);
  return (
    <section className={cn("space-y-section-gap", className)} aria-label="Plantilla">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <InfoTitle as="h2">Plantilla</InfoTitle>
        <p className="text-label text-night-muted">{freeCount} {pluralizeEs(freeCount, "cupo disponible", "cupos disponibles")}</p>
      </div>
      {players.length === 0 && freeCount === 0 && (
        <p className="text-label text-night-muted">{cancelled ? "El partido se canceló: no hay plantilla." : "Todavía no hay jugadores inscritos."}</p>
      )}
      <ul className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {players.flatMap((p, i) => {
          // Mis cupos reservados (el mio y los de mis acompañantes) se pagan juntos con los marcados: mismo texto y mismo boton.
          // `mine` = mi fila base esta sin pagar; `pend` = entradas extra de una compra adicional (mi inscripcion ya esta pagada).
          const isMe = p.userId === currentUserId;
          const mine = !!mineHeld && isMe && !p.paid;
          // Estado de pago de la fila (y de sus acompañantes: pagan juntos): Pagado, o Reservado con la cuenta regresiva del plazo.
          const payBadge = p.paid
            ? <NightBadge tone="success" size="sm">Inscrito</NightBadge>
            : p.receiptStatus === "pending" ? <NightBadge tone="muted" size="sm">En verificación</NightBadge>
            : p.holdExpiresAt ? <NightBadge tone="muted" size="sm" className="text-crimson">Reservado · <HoldCountdown iso={p.holdExpiresAt} /></NightBadge> : undefined;
          // Entradas reservadas sin pagar (mias o de mis acompañantes): vuelven a mostrar el plazo al regresar del pago.
          const heldIso = p.holdExpiresAt ?? selectionDeadline ?? null;
          const heldBadge = heldIso ? <NightBadge tone="muted" size="sm" className="text-crimson">Reservado · <HoldCountdown iso={heldIso} /></NightBadge> : undefined;
          return [
            <PlayerRow
              key={p.userId}
              name={p.name}
              avatar={p.avatar}
              isMe={p.userId === currentUserId}
              goalkeeper={isGoalkeeper(p.position)}
              number={seatOf[i]}
              index={rowIndex(i)}
              highlight={mine && coveredSeats === undefined}
              selected={mine && coveredSeats === undefined}
              action={mine && coveredSeats === undefined ? heldBadge : payBadge}
            />,
            // Cada acompañante ocupa un cupo propio: sin su fila la numeracion saltaria (3 -> 9) y parecerian jugadores perdidos.
            ...Array.from({ length: p.guests - pendingExtra(p) }, (_, g) => {
              // En verificacion solo se quitan las entradas posteriores a las que cubre el comprobante (la fila base es la 1.ª).
              const held = mine && (coveredSeats === undefined || g + 2 > coveredSeats);
              const verifyingExtra = held && coveredSeats !== undefined;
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
                onSelect={held && onRemoveGuest ? onRemoveGuest : undefined}
                disabled={busy}
                title={held && onRemoveGuest ? "Quitar invitado" : undefined}
                number={seatOf[i] + g + 1}
                index={rowIndex(i) + g + 1}
                action={verifyingExtra ? <NightBadge tone="muted" size="sm">Por pagar</NightBadge> : held ? heldBadge : payBadge}
              />
              );
            }),
          ];
        })}
        {/* Entradas extra reservadas sin pagar: van al final de la plantilla (se compraron despues), sin mover a los demas. */}
        {players.flatMap((p) => {
          const n = pendingExtra(p);
          if (n === 0) return [];
          const held = !!mineHeld && p.userId === currentUserId;
          const before = players.slice(0, players.indexOf(p)).reduce((t, q) => t + pendingExtra(q), 0);
          const badge = p.holdExpiresAt ? <NightBadge tone="muted" size="sm" className="text-crimson">Reservado · <HoldCountdown iso={p.holdExpiresAt} /></NightBadge> : undefined;
          return Array.from({ length: n }, (_, g) => (
            <PlayerRow
              key={`${p.userId}-extra-${g}`}
              name={p.guestNames?.[p.guests - n + g]?.trim() || "Invitado"}
              placeholder
              guest
              muted
              highlight={held}
              selected={held}
              onSelect={held && onRemoveGuest ? onRemoveGuest : undefined}
                disabled={busy}
              title={held && onRemoveGuest ? "Quitar invitado" : undefined}
              number={baseTotal + before + g + 1}
              index={baseTotal + before + g}
              action={badge}
            />
          ));
        })}
        {/* Todos los cupos libres son iguales: si puedes tomar cupos, cada uno se marca tocando la fila (varios a la vez). */}
        {Array.from({ length: freeCount }, (_, i) => {
          const showJoin = !!canJoin;
          const picked = selected.includes(i);
          const blocked = !!limitReached && !picked;
          // Entradas marcadas: la primera es mia (con mi foto) si todavia no estoy en la plantilla; las demas son invitados (silueta).
          const mineSeat = picked && !iAmIn && i === 0 && !!me;
          const guestSeat = picked && !mineSeat;
          return (
            <PlayerRow
              key={`free-${i}`}
              number={nextSeat + i}
              index={nextSeat - 1 + i}
              name={mineSeat ? me!.name : guestSeat ? "Invitado" : "Disponible"}
              avatar={mineSeat ? me!.avatar : undefined}
              isMe={mineSeat}
              placeholder={!mineSeat}
              guest={guestSeat}
              muted={guestSeat}
              empty={!picked}
              highlight={showJoin}
              onSelect={showJoin ? () => onToggle?.(i) : undefined}
              disabled={busy || blocked}
              title={blocked ? "Máximo de entradas por persona" : undefined}
              selected={picked}
              action={picked && selectionDeadline ? <NightBadge tone="muted" size="sm" className="text-crimson">Reservado · <HoldCountdown iso={selectionDeadline} /></NightBadge> : undefined}
              // Sin boton ni etiqueta: la fila entera es el control (role=button, aria-pressed, Enter/Espacio). Al marcarla aparece con mi foto (la primera) o como "Invitado" (las demas).
            />
          );
        })}
      </ul>
    </section>
  );
}

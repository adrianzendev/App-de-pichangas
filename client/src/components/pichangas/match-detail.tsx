import { useEffect, useRef, useState, type ReactNode } from "react";
import { apiRequest } from "@/lib/queryClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { markMatchSeen } from "@/lib/seen-matches";
import { surfaceClass } from "@/components/pichangas/surface";
import { useLocation } from "wouter";
import { CalendarDays, Clock, FileText, Layers, MapPin, Search, Timer, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { RuleList } from "@/components/pichangas/rule-list";
import { PlayerRow } from "@/components/pichangas/player-row";
import { VenueGallery } from "@/components/pichangas/venue-gallery";
import { CollapsibleCard, InfoTitle, InfoValue, OrganizerCard, SectionCard } from "@/components/pichangas/detail-cards";
import { DirectionsButton } from "@/components/pichangas/directions-button";
import { squadOf } from "@/lib/squad";
import { Button } from "@/components/ui/button";
import { SeatStepper } from "@/components/pichangas/seat-stepper";
import { HoldCountdown, useSecondsLeft } from "@/components/pichangas/hold-countdown";
import { UnpaidLeaveGuard } from "@/components/pichangas/unpaid-leave-guard";
import { SquadList } from "@/components/pichangas/squad-list";
import { InfoRow, MatchInfo } from "@/components/pichangas/match-info";
import { NightBadge, NightEmpty, PitchButton } from "@/components/pichangas/night-ui";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES, ROUTES } from "@/lib/routes";
import {
  FORMAT_LABEL, HOLD_MINUTES, SURFACE_LABEL, coverPhotos, dayLabel, hasEnded, hasStarted, priceLabel, spotsLeft, time12Label,
  timeRange12, useJoinLeave, useMatch, type MatchDetail,
} from "@/lib/pichangas";

interface MatchDetailViewProps {
  matchId: string;
  currentUserId?: string;
}


// Detalle de una pichanga (tema Pichanga Black): quien va, cuanto falta y la accion principal (anotarme / bajarme) siempre a mano.
/**
 * Vigila el plazo de pago de MIS entradas reservadas: al llegar a 00:00 se sueltan (el servidor las libera para los demas)
 * y se refresca el partido hasta que la plantilla ya no las muestre. Se desmonta solo cuando desaparece el plazo.
 */
function HoldExpiryWatcher({ iso, onExpire }: { iso: string; onExpire: () => void }) {
  const left = useSecondsLeft(iso);
  useEffect(() => {
    if (left > 0) return;
    onExpire();
    const id = window.setInterval(onExpire, 3000); // reintenta por si el reloj del servidor va unos segundos atras
    return () => window.clearInterval(id);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function MatchDetailView({ matchId, currentUserId }: MatchDetailViewProps) {
  const [, setLocation] = useLocation();
  const { data: match, isLoading, isError, refetch } = useMatch(matchId);
  const { join, leave } = useJoinLeave(matchId);
  const qc = useQueryClient();
  const { data: meUser } = useQuery<{ name: string; avatar?: string | null } | null>({ queryKey: ["/api/user/current"] });
  const matchKey = [`/api/matches/${matchId}`];
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Abrir el partido lo marca como visto: se apaga su etiqueta "Nuevo" en el feed.
  useEffect(() => { if (match?.id) markMatchSeen(match.id); }, [match?.id]);
  // Cupos libres que marque en la plantilla (indices 0..left-1); se pueden marcar varios, tambien con el selector de abajo.
  const [picked, setPicked] = useState<number[]>([]);
  // Compra adicional (quien ya pago): cuantos entradas extra quiere agregar.
  const [extraCount, setExtraCount] = useState(1);
  // El plazo de pago corre desde que SELECCIONO entradas (no desde que abro la pantalla). Quien ya pago marca extras con el selector o las filas.
  // Cola de cambios de entradas reservadas (+/-): una peticion a la vez, en orden. Van aqui arriba: los hooks no pueden ir despues de un return.
  const heldQueue = useRef<Promise<unknown>>(Promise.resolve());
  const heldInflight = useRef(0);
  // Aviso cuando se acaba el plazo de pago y se pierden las entradas (una sola vez por plazo).
  const [expiredOpen, setExpiredOpen] = useState(false);
  const noticedRef = useRef<string | null>(null);
  const noticeExpired = (iso: string) => { if (noticedRef.current !== iso) { noticedRef.current = iso; setExpiredOpen(true); } };
  const [extraTouched, setExtraTouched] = useState(false);
  const [selDeadline, setSelDeadline] = useState<string | null>(null);
  const selecting = (match?.players.find((p) => p.userId === currentUserId)?.paid ? extraTouched : picked.length > 0);
  useEffect(() => {
    setSelDeadline((prev) => (selecting ? (prev ?? new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString()) : null));
  }, [selecting]);
  const bumpExtra = (n: number) => { setExtraTouched(true); setExtraCount(n); };

  if (isLoading) {
    return (
      <div className="space-y-4 p-4" aria-busy="true">
        <Skeleton className="h-8 w-2/3 bg-night-container" />
        <Skeleton className="h-24 w-full bg-night-container" />
        <Skeleton className="h-40 w-full bg-night-container" />
      </div>
    );
  }
  if (isError || !match) {
    return (
      <div className="p-4">
        <NightEmpty
          icon={<Search className="size-icon-empty" />}
          title="No pudimos cargar este partido"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={<PitchButton onClick={() => refetch()}>Reintentar</PitchButton>}
        />
      </div>
    );
  }

  const waitlist = match.players.filter((p) => p.status === "waitlist" && p.userId !== match.organizerId);
  const me = match.players.find((p) => p.userId === currentUserId);
  const isOrganizer = match.organizerId === currentUserId;
  // El organizador no ocupa cupo ni se lista con los jugadores: va aparte, con su propia ficha.
  const organizer = match.players.find((p) => p.userId === match.organizerId);
  const organizerName = organizer?.name ?? match.organizerName;
  const organizerAvatar = organizer?.avatar ?? match.organizerAvatar ?? null;
  const { players, seatOf, nextSeat } = squadOf(match);
  const left = spotsLeft(match);
  // El plazo que vence primero entre los demas jugadores (reservas sin pagar o compras extra pendientes).
  const otherHoldIso = match.players.filter((p) => p.userId !== currentUserId && p.holdExpiresAt).map((p) => p.holdExpiresAt as string).sort()[0] ?? null;
  const cancelled = match.status === "cancelled" || match.status === "finished";
  // Ya empezo (en juego): no admite inscripciones ni entradas extra.
  const started = hasStarted(match);
  // Anotado sin pagar: los cupos marcados se suman a los que ya tengo (yo + acompañantes). Maximo 6 por persona y nunca mas de los libres.
  const baseSeats = me?.status === "confirmed" ? 1 + me.guests : 0;
  const maxPicks = Math.max(0, Math.min(left, 6 - baseSeats));
  // El tope limita la CANTIDAD de cupos marcados (no a cuales filas): cualquier "Disponible" se puede marcar mientras no se llegue al tope.
  const picks = picked.filter((i) => i < left).slice(0, maxPicks);
  const limitReached = picks.length >= maxPicks;
  // Compra adicional (como el cine): quien ya pago puede comprar mas entradas; los extra pendientes tienen su propio plazo y pago.
  const pending = me?.paid ? (me.pendingSeats ?? 0) : 0;
  const extraMax = me?.paid && me.status === "confirmed" && !isOrganizer && !cancelled && !started ? Math.max(0, Math.min(left, 6 - (1 + me.guests))) : 0;
  const canPick = !cancelled && !started && !isOrganizer && maxPicks > 0 && (!me || (me.status === "confirmed" && !me.paid));
  // Ya pagado: las entradas extra que muestra el selector se ven marcadas en la plantilla (mismo numero en los dos lados).
  const extraPicks = extraMax > 0 && pending === 0 ? Array.from({ length: Math.min(extraCount, extraMax) }, (_, i) => i) : [];
  const seatsPickable = canPick || (me?.paid === true && me.status === "confirmed" && extraMax > 0 && pending === 0);
  const seatsSelected = me?.paid ? extraPicks : picks;
  const seatsLimitReached = me?.paid ? Math.min(extraCount, extraMax) >= extraMax : limitReached;
  const toggleSeat = (i: number) => {
    if (me?.paid) { bumpExtra(Math.max(1, Math.min(i + 1, extraMax))); return; }
    togglePick(i);
  };
  const seatCount = me ? baseSeats + picks.length : Math.max(1, picks.length);
  const maxSeats = me ? baseSeats + maxPicks : Math.max(1, maxPicks);
  // Con la reserva sin pagar se puede bajar hasta 1 cupo (quitando invitados); ya pagada, no.
  const minSeats = me?.paid ? baseSeats : 1;
  // Los cupos marcados siempre son CONSECUTIVOS desde el primer cupo libre: marcar uno marca desde el primero hasta ese; desmarcar uno quita ese y los siguientes.
  const pickFirst = (n: number) => setPicked(Array.from({ length: Math.max(0, Math.min(n, maxPicks)) }, (_, i) => i));
  const togglePick = (i: number) => {
    if (picks.includes(i)) pickFirst(i);
    else pickFirst(i + 1);
  };
  const addSeat = () => {
    if (picks.length === 0 && !me) { pickFirst(2); return; }
    if (limitReached) return;
    pickFirst(picks.length + 1);
  };
  // Sumar o quitar una entrada de mi reserva sin pagar (o de mis entradas extra pendientes): la plantilla cambia AL INSTANTE
  // (actualizacion optimista desde la copia guardada, asi varios clics seguidos se acumulan) y al servidor se envia el total en una
  // cola (una peticion a la vez, en orden). La lista se revalida una sola vez, cuando ya no quedan peticiones pendientes.
  const changeHeld = (delta: 1 | -1) => {
    const cached = qc.getQueryData<MatchDetail>(matchKey);
    const mineNow = cached?.players.find((p) => p.userId === currentUserId);
    if (!cached || !mineNow) return;
    const pendingNow = mineNow.paid ? (mineNow.pendingSeats ?? 0) : 0;
    const target = (mineNow.paid ? pendingNow : mineNow.guests) + delta;
    if (target < 0 || (delta > 0 && (spotsLeft(cached) <= 0 || 2 + mineNow.guests > 6))) return;
    const input = mineNow.paid ? { extra: target } : { paid: false, guests: target };
    qc.setQueryData<MatchDetail>(matchKey, {
      ...cached,
      confirmedCount: Math.max(0, cached.confirmedCount + delta),
      players: cached.players.map((p) => p.userId !== currentUserId ? p : { ...p, guests: Math.max(0, p.guests + delta), pendingSeats: p.paid ? target : p.pendingSeats }),
    });
    heldInflight.current += 1;
    heldQueue.current = heldQueue.current
      .then(() => apiRequest("POST", `/api/matches/${match.id}/join`, input))
      .catch((e) => toast({ variant: "destructive", title: delta > 0 ? "No pudimos agregar la entrada" : "No pudimos quitar la entrada", description: e instanceof Error ? e.message : undefined }))
      .finally(() => {
        heldInflight.current -= 1;
        if (heldInflight.current === 0) void qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/matches") });
      });
  };
  const removeSeat = () => (picks.length > 0 ? setPicked(picks.slice(0, -1)) : changeHeld(-1));
  const busy = join.isPending || leave.isPending;

  // Primero se paga, luego esta el ticket: solo quien ya pago (o el partido es gratis) abre el pase digital.
  // El suplente entra a la lista sin pagar; paga cuando le toca un cupo.
  const doJoin = (paid: boolean) => {
    join.mutate({ paid, guests: seatCount - 1 }, {
      onSuccess: (r) => {
        if (r.status === "confirmed" && r.paid) setLocation(PLAY_ROUTES.pass(match));
        else toast({ title: "Estás en la lista de suplentes", description: "Si alguien se baja, entras tú." });
      },
      onError: (e) => toast({ variant: "destructive", title: "No pudimos inscribirte", description: e instanceof Error ? e.message : undefined }),
    });
  };
  // Con cupo libre se va a "Confirmar y pagar" (gratis: se anota directo); sin cupo solo queda entrar de suplente.
  const requestJoin = () => {
    if (!currentUserId) { setLocation(ROUTES.login); return; }
    if (left === 0) { doJoin(false); return; }
    if (Number(match.pricePerPlayer) <= 0) { doJoin(true); return; }
    // Al ir a pagar los cupos se reservan por 10 minutos: si no se paga a tiempo se liberan para los demas.
    join.mutate({ paid: false, guests: seatCount - 1 }, {
      onSuccess: () => setLocation(`${PLAY_ROUTES.pay(match)}${seatCount > 1 ? `?entradas=${seatCount}` : ""}`),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos comprar tus entradas", description: e instanceof Error ? e.message : undefined }),
    });
  };
  const onLeave = () => {
    leave.mutate(undefined, {
      onSuccess: () => toast({ title: "Te bajaste del partido" }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos bajarte", description: e instanceof Error ? e.message : undefined }),
    });
  };

  // El selector se muestra siempre que se pueda comprar; con un solo lugar libre queda en 1 y el "+" deshabilitado.
  const reservedUnpaid = !!me && me.status === "confirmed" && !me.paid && !cancelled && !started && !isOrganizer;
  const stepper = canPick || reservedUnpaid ? (
    <SeatStepper className="lg:ml-auto lg:shrink-0" label="Entradas" value={seatCount} min={minSeats} max={maxSeats} onAdd={addSeat} onRemove={removeSeat} />
  ) : null;
  const joinLabel = left > 0 ? (seatCount > 1 ? "Comprar entradas" : "Comprar entrada") : "Inscribirme de suplente";
  const payLabel = seatCount > 1 ? "Comprar entradas" : "Comprar entrada";
  // Anotado sin pagar: va al pago con todos los cupos (los que ya tenia + los marcados).
  const payNow = () => {
    const go = () => setLocation(`${PLAY_ROUTES.pay(match)}${seatCount > 1 ? `?entradas=${seatCount}` : ""}`);
    // Si marco mas cupos, se reservan tambien antes de pasar al pago.
    if (seatCount > baseSeats) {
      join.mutate({ paid: false, guests: seatCount - 1 }, {
        onSuccess: go,
        onError: (e) => toast({ variant: "destructive", title: "No pudimos comprar tus entradas", description: e instanceof Error ? e.message : undefined }),
      });
    } else go();
  };

  let cta: ReactNode;
  if (cancelled) {
    cta = <Button variant="night-secondary" size="lg" className="w-full uppercase" disabled>Partido cancelado</Button>;
  } else if (isOrganizer) {
    cta = <Button variant="night-secondary" size="lg" className="w-full uppercase" disabled>Eres el anfitrión de este partido</Button>;
  } else if (started && !me?.paid) {
    cta = <Button variant="night-secondary" size="lg" className="w-full uppercase" disabled>Inscripciones cerradas · el partido ya empezó</Button>;
  } else if (me) {
    if (me.status === "waitlist") {
      cta = (
        <Button variant="night-secondary" size="lg" className="w-full uppercase" disabled={busy} onClick={() => setConfirmLeave(true)}>Salir de suplentes</Button>
      );
    } else if (me.paid && pending > 0 && me.receiptStatus === "pending") {
      cta = <Button variant="night-secondary" size="lg" className="w-full uppercase" disabled>Pago en verificación</Button>;
    } else if (me.paid && pending > 0) {
      // Entradas extra reservados: se pagan aparte, sin tocar lo que ya pagaste.
      cta = (
        <div className="space-y-2 lg:contents">
          {pending > 0 && (
            <SeatStepper
              className="lg:ml-auto lg:shrink-0" label="Entradas" value={pending} min={1} max={pending + extraMax}
              onAdd={() => changeHeld(1)}
              onRemove={() => changeHeld(-1)}
            />
          )}
          <PitchButton className="w-full uppercase lg:basis-full" disabled={busy} onClick={() => setLocation(PLAY_ROUTES.pay(match))}>{pending === 1 ? "Comprar entrada" : "Comprar entradas"}</PitchButton>
        </div>
      );
    } else if (!me.paid && me.receiptStatus === "pending") {
      cta = <Button variant="night-secondary" size="lg" className="w-full uppercase" disabled>Pago en verificación</Button>;
    } else if (!me.paid) {
      cta = (
        <div className="space-y-2 lg:contents">
          {stepper}
          <PitchButton className="w-full uppercase lg:basis-full" disabled={busy} onClick={payNow}>{payLabel}</PitchButton>
        </div>
      );
    } else if (extraMax > 0) {
      // Ya inscrito y pagado: se puede comprar de nuevo (entradas extra) mientras haya lugar.
      const n = Math.min(extraCount, extraMax);
      cta = (
        <div className="space-y-2 lg:contents">
          <SeatStepper className="lg:ml-auto lg:shrink-0" label="Entradas extra" value={n} min={1} max={extraMax} onAdd={() => bumpExtra(n + 1)} onRemove={() => bumpExtra(Math.max(1, n - 1))} />
          <PitchButton
            className="w-full uppercase lg:basis-full" disabled={busy}
            onClick={() => join.mutate({ extra: n }, {
              onSuccess: async () => {
                await qc.refetchQueries({ queryKey: matchKey });
                setExtraTouched(false);
                setLocation(PLAY_ROUTES.pay(match));
              },
              onError: (e) => toast({ variant: "destructive", title: "No pudimos comprar las entradas", description: e instanceof Error ? e.message : undefined }),
            })}
          >
            {join.isPending ? "Reservando tu entrada…" : n > 1 ? "Comprar entradas" : "Comprar entrada"}
          </PitchButton>
        </div>
      );
    } else {
      cta = null;
    }
  } else {
    cta = (
      <div className="space-y-2 lg:contents">
        {stepper}
        <PitchButton className="w-full uppercase lg:basis-full" disabled={busy} onClick={requestJoin}>{join.isPending ? "Reservando tu entrada…" : joinLabel}</PitchButton>
      </div>
    );
  }

  // Aviso del plazo de pago: va abajo de la barra, separado por una linea (no compite con el total ni con el boton).
  let holdNote: ReactNode = null;
  let holdIso: string | null = null;
  if (!cancelled && !isOrganizer) {
    if (me && me.status !== "waitlist" && (!me.paid || pending > 0) && me.holdExpiresAt) {
      holdIso = me.holdExpiresAt;
      holdNote = <>Paga en <HoldCountdown iso={me.holdExpiresAt} /> (antes de las {time12Label(me.holdExpiresAt)}) o perderás {(me.paid ? pending : seatCount) > 1 ? "tus entradas" : "tu entrada"}.</>;
    } else if (me?.paid && pending === 0 && extraMax > 0 && extraTouched) {
      holdNote = selDeadline ? <>Paga en <HoldCountdown iso={selDeadline} /> o perderás {Math.min(extraCount, extraMax) > 1 ? "tus entradas" : "tu entrada"}.</> : null;
    } else if (!me && left > 0 && picks.length > 0) {
      holdNote = selDeadline ? <>Paga en <HoldCountdown iso={selDeadline} /> o perderás {picks.length > 1 ? "tus entradas" : "tu entrada"}.</> : null;
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      {/* Movil: una columna en este orden. Escritorio: cuadricula de 2 columnas con posiciones fijas (lg:col-start-1 / lg:col-start-2), cada columna apila sus tarjetas. */}
      <div className="flex-1 space-y-section-gap p-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0 lg:p-0 lg:pb-6">
        <div className="space-y-2 lg:col-span-2 lg:row-start-1">
          <h1 className="text-heading font-extrabold uppercase text-night-text">{match.title}</h1>
          <div className="flex flex-wrap gap-2">
            {started && !hasEnded(match) && !cancelled && <NightBadge tone="crimson">En juego</NightBadge>}
            {(hasEnded(match) || match.status === "finished") && match.status !== "cancelled" && <NightBadge tone="muted">Finalizado</NightBadge>}
            {left === 1 && !cancelled && !started && <NightBadge tone="crimson">Última entrada</NightBadge>}
            {me?.status === "waitlist" && <NightBadge tone="pitch">Suplente</NightBadge>}
          </div>
        </div>

        {/* Dos columnas independientes: cada una apila sus tarjetas, asi la altura de una no abre huecos en la otra. */}
        <div className="space-y-section-gap lg:col-start-1 lg:row-start-2">
        <div className="relative h-36 overflow-hidden rounded-lg bg-night-high lg:h-72">
          <VenueGallery venue={{ photos: coverPhotos(match) }} alt={`Cancha ${match.venue.name}`} className="h-full w-full" />
        </div>

        <MatchInfo match={match} organizer={{ name: organizerName, avatar: organizerAvatar, bio: match.organizerBio, isMe: isOrganizer }} />

        </div>

        <div className="space-y-section-gap lg:col-start-2 lg:row-start-2">
        <SquadList
          players={players}
          seatOf={seatOf}
          nextSeat={nextSeat}
          maxPlayers={match.maxPlayers}
          confirmedCount={match.confirmedCount}
          left={left}
          currentUserId={currentUserId}
          me={meUser ? { name: meUser.name, avatar: meUser.avatar } : undefined}
          cancelled={cancelled}
          canJoin={seatsPickable}
          selected={seatsSelected}
          selectionDeadline={holdIso ?? selDeadline}
          mineHeld={!!me && me.status === "confirmed" && !isOrganizer && (!me.paid || pending > 0)}
          limitReached={seatsLimitReached}
          onToggle={toggleSeat}
          onRemoveGuest={() => changeHeld(-1)}
          busy={busy}
        />

        {/* Plegado por defecto: las reglas ya se leen en el pase y no deben competir con la plantilla ni con el boton de pago. */}
        <CollapsibleCard title="Reglas del encuentro"><RuleList startsAt={match.startsAt} /></CollapsibleCard>

        {waitlist.length > 0 && (
          <SectionCard title="Suplentes" description="Entran por orden de llegada si alguien se baja.">
            <ul className="space-y-2">
              {waitlist.map((p, i) => (
                <PlayerRow key={p.userId} name={p.name} avatar={p.avatar} isMe={p.userId === currentUserId} number={i + 1} />
              ))}
            </ul>
          </SectionCard>
        )}

        </div>

        {/* La descripcion va fuera de las cajas, a todo el ancho en escritorio (debajo de la plantilla y los datos): mismo InfoRow. */}
        {match.description && (
          <InfoRow icon={FileText} title="Descripción" className="px-1 lg:col-span-2 lg:row-start-3">
            <span className="whitespace-pre-line">{match.description}</span>
          </InfoRow>
        )}
      </div>

      {/* Accion principal fija al fondo: superficie propia (night-high, mas clara que el fondo) para que no se funda con la pagina; sin sombra. El boton se estira a todo el ancho, alineado con el contenido. */}
      <div className="sticky bottom-0 border border-night-high bg-night-container p-4 lg:rounded-lg lg:p-6">
        {/* Escritorio en dos filas: arriba el total y el selector de cupos; abajo el boton a todo el ancho. */}
        <div className="w-full lg:flex lg:flex-wrap lg:items-center lg:gap-x-6 lg:gap-y-3">
          <div className="mb-3 flex items-baseline justify-between lg:mb-0 lg:shrink-0 lg:flex-col lg:items-start lg:gap-1">
            <span className="text-label font-bold uppercase text-night-muted">Total</span>
            <span className="text-subheading font-extrabold text-pitch">{priceLabel(Number(match.pricePerPlayer) * (me?.paid ? (pending > 0 ? pending : Math.min(extraCount, Math.max(1, extraMax))) : Math.max(1, seatCount)))}</span>
          </div>
          {cta}
        </div>
        {/* Plazos de los DEMAS: cuando vence el primero se refresca el partido y sus entradas se liberan para el resto. */}
        {otherHoldIso && <HoldExpiryWatcher key={otherHoldIso} iso={otherHoldIso} onExpire={() => { void refetch(); }} />}
        {/* Reserva sin pagar y sin comprobante enviado: al retroceder se avisa que falta completar el pago. */}
        {holdIso && me?.receiptStatus !== "pending" && <UnpaidLeaveGuard iso={holdIso} payPath={PLAY_ROUTES.pay(match)} />}
        {holdIso && <HoldExpiryWatcher iso={holdIso} onExpire={() => { noticeExpired(holdIso); void refetch(); setPicked([]); setExtraCount(1); }} />}
        {selDeadline && !holdIso && <HoldExpiryWatcher iso={selDeadline} onExpire={() => { noticeExpired(selDeadline); setPicked([]); setExtraTouched(false); setExtraCount(1); }} />}
        {holdNote && <p className="mt-4 border-t border-night-high pt-3 text-center text-label font-bold text-crimson">{holdNote}</p>}
      </div>

      <Dialog open={expiredOpen} onOpenChange={setExpiredOpen}>
        <DialogContent className="border-night-highest bg-night text-night-text">
          <DialogHeader>
            <DialogTitle className="text-night-text">Se acabó el tiempo</DialogTitle>
            <DialogDescription className="text-night-muted">No pagaste a tiempo y liberamos tus entradas para los demás jugadores. Si todavía quedan lugares, puedes volver a comprarlas.</DialogDescription>
          </DialogHeader>
          <PitchButton className="w-full uppercase" onClick={() => setExpiredOpen(false)}>Entendido</PitchButton>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title="¿Salir de la lista de suplentes?"
        confirmLabel="Salir"
        cancelLabel="Quedarme"
        destructive
        onConfirm={onLeave}
      />
    </div>
  );
}

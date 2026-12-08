import { PriceTag } from "@/components/pichangas/match-bits";
import { NightHeading } from "@/components/pichangas/night-ui";
import { Badge } from "@/components/ui/badge";
import { CURRENT_USER_KEY, invalidateMatches } from "@/lib/query-keys";
import { SEATS_PER_PERSON_MAX } from "@shared/limits";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { apiRequest } from "@/lib/queryClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { countMatchView, markMatchSeen } from "@/lib/seen-matches";
import { useLocation } from "wouter";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlayerRow } from "@/components/pichangas/player-row";
import { VenueGallery } from "@/components/pichangas/venue-gallery";
import { SectionCard, InfoTitle } from "@/components/pichangas/detail-cards";
import { squadOf } from "@/lib/squad";
import { SeatStepper } from "@/components/pichangas/seat-stepper";
import { HoldCountdown, useSecondsLeft } from "@/components/pichangas/hold-countdown";
import { UnpaidLeaveGuard } from "@/components/pichangas/unpaid-leave-guard";
import { SquadList } from "@/components/pichangas/squad-list";
import { InfoRow, MatchInfo } from "@/components/pichangas/match-info";
import { PAGE_NARROW } from "@/components/pichangas/night-ui";
import { DetailSkeleton, LoadError, NightScreen } from "@/components/pichangas/night-states";
import { toast } from "@/hooks/use-toast";
import { MatchScreen } from "@/components/pichangas/split-layout";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MQ } from "@/lib/breakpoints";
import { cn } from "@/lib/utils";
import { pluralizeEs } from "@/lib/pluralize";
import { PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { rememberPostLogin } from "@/lib/post-login";
import {
  coverPhotos, hasEnded, hasStarted, priceLabel, spotsLeft, time12Label,
  useJoinLeave, useMatch, type MatchDetail,
} from "@/lib/pichangas";
import { Button } from "@/components/ui/button";

interface MatchDetailViewProps {
  matchId: string;
  currentUserId?: string;
  /** Nivel del titulo del partido: 1 en escritorio; 2 cuando la cabecera movil (`MobileSubHeader`) ya es el h1. */
  titleLevel?: 1 | 2;
}

/** Estado del partido en lugar del boton de accion (cancelado, pago en verificacion...): texto con role=status, no un boton deshabilitado. */
function StatusBlock({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex min-h-12 w-full items-center justify-center rounded-full bg-night-high px-5 py-2 text-center text-label font-semibold text-night-text lg:basis-full">
      {children}
    </p>
  );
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

export function MatchDetailView({ matchId, currentUserId, titleLevel = 1 }: MatchDetailViewProps) {
  const isDesktop = useMediaQuery(MQ.lg);
  const [, setLocation] = useLocation();
  const { data: match, isLoading, isError, refetch } = useMatch(matchId);
  const { join, leave } = useJoinLeave(matchId);
  const qc = useQueryClient();
  const { data: meUser } = useQuery<{ name: string; avatar?: string | null } | null>({ queryKey: CURRENT_USER_KEY });
  const matchKey = [`/api/matches/${matchId}`];
  const [confirmLeave, setConfirmLeave] = useState(false);
  // Abrir el partido lo marca como visto: se apaga su etiqueta "Nuevo" en el feed.
  useEffect(() => { if (match?.id) { markMatchSeen(match.id); countMatchView(match.id); } }, [match?.id]);
  // Cupos libres que marque en la plantilla (indices 0..left-1); se pueden marcar varios, tambien con el selector de abajo.
  const [picked, setPicked] = useState<number[]>([]);
  // Compra adicional (quien ya pago): cuantos entradas extra quiere agregar.
  const [extraCount, setExtraCount] = useState(1);
  // Cola de cambios de entradas reservadas (+/-): una peticion a la vez, en orden. Van aqui arriba: los hooks no pueden ir despues de un return.
  const heldQueue = useRef<Promise<unknown>>(Promise.resolve());
  const heldInflight = useRef(0);
  // Aviso cuando se acaba el plazo de pago y se pierden las entradas (una sola vez por plazo).
  const [expiredOpen, setExpiredOpen] = useState(false);
  const noticedRef = useRef<string | null>(null);
  const noticeExpired = (iso: string) => { if (noticedRef.current !== iso) { noticedRef.current = iso; setExpiredOpen(true); } };

  if (isLoading) return <DetailSkeleton className={cn(PAGE_NARROW, "px-page-h py-4 lg:max-w-none lg:px-0")} />;
  if (isError || !match) {
    return <NightScreen><LoadError title="No pudimos cargar este partido" onRetry={() => refetch()} /></NightScreen>;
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
  // Pago en verificacion: se pueden SUMAR entradas (se pagan apenas se confirme el pago actual); las ya enviadas a revision no se quitan.
  const verifying = !!me && me.status === "confirmed" && !me.paid && me.receiptStatus === "pending" && !isOrganizer && !cancelled && !started;
  const covered = verifying ? Math.min(me?.receiptSeats ?? baseSeats, baseSeats) : baseSeats;
  const maxPicks = Math.max(0, Math.min(left, SEATS_PER_PERSON_MAX - baseSeats));
  // El tope limita la CANTIDAD de cupos marcados (no a cuales filas): cualquier "Disponible" se puede marcar mientras no se llegue al tope.
  const picks = picked.filter((i) => i < left).slice(0, maxPicks);
  const limitReached = picks.length >= maxPicks;
  // Compra adicional (como el cine): quien ya pago puede comprar mas entradas; los extra pendientes tienen su propio plazo y pago.
  const pending = me?.paid ? (me.pendingSeats ?? 0) : 0;
  const extraMax = me?.paid && me.status === "confirmed" && !isOrganizer && !cancelled && !started ? Math.max(0, Math.min(left, SEATS_PER_PERSON_MAX - (1 + me.guests))) : 0;
  const canPick = !cancelled && !started && !isOrganizer && maxPicks > 0 && (!me || (me.status === "confirmed" && !me.paid));
  // Ya pagado: las entradas extra que muestra el selector se ven marcadas en la plantilla (mismo numero en los dos lados).
  const extraPicks = extraMax > 0 && pending === 0 ? Array.from({ length: Math.min(extraCount, extraMax) }, (_, i) => i) : [];
  const seatsPickable = canPick || (me?.paid === true && me.status === "confirmed" && extraMax > 0 && pending === 0);
  const seatsSelected = me?.paid ? extraPicks : picks;
  const seatsLimitReached = me?.paid ? Math.min(extraCount, extraMax) >= extraMax : limitReached;
  const toggleSeat = (i: number) => {
    if (me?.paid) { setExtraCount(Math.max(1, Math.min(i + 1, extraMax))); return; }
    togglePick(i);
  };
  const seatCount = me ? baseSeats + picks.length : Math.max(1, picks.length);
  const maxSeats = me ? baseSeats + maxPicks : Math.max(1, maxPicks);
  // Con la reserva sin pagar se puede bajar hasta 1 cupo (quitando invitados); ya pagada, no.
  const minSeats = me?.paid ? baseSeats : verifying ? covered : 1;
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
    if (target < 0 || (delta > 0 && (spotsLeft(cached) <= 0 || 2 + mineNow.guests > SEATS_PER_PERSON_MAX))) return;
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
        if (heldInflight.current === 0) void invalidateMatches(qc);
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
    // Sin sesion: tras iniciar sesion vuelve a este partido (no al feed).
    if (!currentUserId) { rememberPostLogin(window.location.pathname + window.location.search); setLocation(ROUTES.login); return; }
    if (left === 0) { doJoin(false); return; }
    if (Number(match.pricePerPlayer) <= 0) { doJoin(true); return; }
    // Va directo a "Confirmar y pagar" (sin esperar aqui con "Reservando…"): esa pantalla reserva los cupos por 10 minutos
    // (match-checkout.tsx) y, si ya no quedan, lo dice ahi con un boton para volver al partido.
    setLocation(`${PLAY_ROUTES.pay(match)}${seatCount > 1 ? `?entradas=${seatCount}` : ""}`);
  };
  const onLeave = () => {
    leave.mutate(undefined, {
      onSuccess: () => toast({ title: "Te bajaste del partido" }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos bajarte", description: e instanceof Error ? e.message : undefined }),
    });
  };

  // El selector se muestra siempre que se pueda comprar; con un solo lugar libre queda en 1 y el "+" deshabilitado.
  const reservedUnpaid = !!me && me.status === "confirmed" && !me.paid && !cancelled && !started && !isOrganizer;
  // Pago en verificacion: el selector cuenta solo las entradas EXTRA que se suman ahora (no las que ya estan en revision).
  const stepper = verifying ? (
    <SeatStepper
      className="w-full" label="Entradas extra" value={picks.length} min={0} max={maxPicks}
      onAdd={() => pickFirst(picks.length + 1)} onRemove={() => setPicked(picks.slice(0, -1))}
    />
  ) : canPick || reservedUnpaid ? (
    <SeatStepper className="w-full" label="Entradas" value={seatCount} min={minSeats} max={maxSeats} onAdd={addSeat} onRemove={removeSeat} />
  ) : null;
  const joinLabel = left > 0 ? "Inscribirme" : "Inscribirme de suplente";
  const payLabel = "Inscribirme";
  // Con el pago en verificacion: reserva las entradas extra; se pagan apenas se confirme el pago actual.
  const buyMoreWhileVerifying = () => {
    if (picks.length === 0) {
      toast({ title: "Elige cuántas entradas más quieres", description: "Usa el selector o marca cupos en la plantilla." });
      return;
    }
    join.mutate({ paid: false, guests: seatCount - 1, requireSpots: true }, {
      onSuccess: () => {
        setPicked([]);
        toast({ variant: "success", title: "Entradas extra reservadas", description: "Primero revisamos el pago que ya enviaste. Cuando se confirme, te toca pagar estas entradas." });
      },
      onError: (e) => { void refetch(); toast({ variant: "destructive", title: "No pudimos reservar las entradas", description: e instanceof Error ? e.message : undefined }); },
    });
  };
  // Anotado sin pagar: va al pago con todos los cupos (los que ya tenia + los marcados).
  const payNow = () => {
    const go = () => setLocation(`${PLAY_ROUTES.pay(match)}${seatCount > 1 ? `?entradas=${seatCount}` : ""}`);
    // Si marco mas cupos, se reservan tambien antes de pasar al pago.
    if (seatCount > baseSeats) {
      join.mutate({ paid: false, guests: seatCount - 1, requireSpots: true }, {
        onSuccess: go,
        onError: (e) => { void refetch(); toast({ variant: "destructive", title: "No pudimos inscribirte", description: e instanceof Error ? e.message : undefined }); },
      });
    } else go();
  };

  // Ya inscrito: el boton dice solo "Inscribir"; al tocarlo se aclara que compra entradas extra.
  const alreadyIn = (extra: number) => toast({ title: "Ya estás inscrito", description: `Ahora compras ${extra} ${pluralizeEs(extra, "entrada")} más para tus acompañantes.` });

  let cta: ReactNode;
  // cta de solo estado (sin accion): la barra no muestra el total.
  let statusOnly = false;
  // Pago en verificacion: el selector sigue visible pero bloqueado (no se puede cambiar lo que ya se envio a revisar).
  let lockedSeats: number | undefined;
  const verifyingBlock = (seats: number) => (
    <div className="space-y-2 lg:contents">
      <SeatStepper className="w-full" label="Entradas" value={seats} min={seats} max={seats} onAdd={() => undefined} onRemove={() => undefined} />
      <Button className="w-full lg:order-2" disabled>Inscribir</Button>
    </div>
  );
  if (cancelled) {
    statusOnly = true;
    cta = <StatusBlock>Partido cancelado</StatusBlock>;
  } else if (isOrganizer) {
    statusOnly = true;
    cta = <StatusBlock>Eres el anfitrión de este partido</StatusBlock>;
  } else if (started && !me?.paid) {
    statusOnly = true;
    cta = <StatusBlock>Inscripciones cerradas: el partido ya empezó</StatusBlock>;
  } else if (me) {
    if (me.status === "waitlist") {
      cta = (
        <Button variant="secondary" className="w-full lg:order-2" isLoading={leave.isPending} disabled={busy} onClick={() => setConfirmLeave(true)}>Salir de suplentes</Button>
      );
    } else if (me.paid && pending > 0 && me.receiptStatus === "pending") {
      lockedSeats = pending;
      cta = verifyingBlock(pending);
    } else if (me.paid && pending > 0) {
      // Entradas extra reservados: se pagan aparte, sin tocar lo que ya pagaste.
      cta = (
        <div className="space-y-2 lg:contents">
          <SeatStepper
            className="w-full" label="Entradas" value={pending} min={1} max={pending + extraMax}
            onAdd={() => changeHeld(1)}
            onRemove={() => changeHeld(-1)}
          />
          <Button className="w-full lg:order-2" disabled={busy} onClick={() => { alreadyIn(pending); setLocation(PLAY_ROUTES.pay(match)); }}>Inscribir</Button>
        </div>
      );
    } else if (!me.paid && me.receiptStatus === "pending") {
      cta = (
        <div className="space-y-2 lg:contents">
          {stepper}
          <Button className="w-full lg:order-2" isLoading={join.isPending} disabled={busy} onClick={buyMoreWhileVerifying}>
            Inscribir
          </Button>
        </div>
      );
    } else if (!me.paid) {
      cta = (
        <div className="space-y-2 lg:contents">
          {stepper}
          <Button className="w-full lg:order-2" isLoading={join.isPending} disabled={busy} onClick={payNow}>{payLabel}</Button>
        </div>
      );
    } else if (extraMax > 0) {
      // Ya inscrito y pagado: se puede comprar de nuevo (entradas extra) mientras haya lugar.
      const n = Math.min(extraCount, extraMax);
      cta = (
        <div className="space-y-2 lg:contents">
          <SeatStepper className="w-full" label="Entradas extra" value={n} min={1} max={extraMax} onAdd={() => setExtraCount(n + 1)} onRemove={() => setExtraCount(Math.max(1, n - 1))} />
          <Button
            className="w-full lg:order-2" isLoading={join.isPending} disabled={busy}
            onClick={() => { alreadyIn(n); join.mutate({ extra: n }, {
              onSuccess: async () => {
                await qc.refetchQueries({ queryKey: matchKey });
                setLocation(PLAY_ROUTES.pay(match));
              },
              onError: (e) => toast({ variant: "destructive", title: "No pudimos inscribir a tus acompañantes", description: e instanceof Error ? e.message : undefined }),
            }); }}
          >
            {join.isPending ? "Inscribiendo…" : "Inscribir"}
          </Button>
        </div>
      );
    } else {
      cta = null;
    }
  } else {
    cta = (
      <div className="space-y-2 lg:contents">
        {stepper}
        <Button className="w-full lg:order-2" isLoading={join.isPending} disabled={busy} onClick={requestJoin}>{join.isPending ? "Inscribiendo…" : joinLabel}</Button>
      </div>
    );
  }

  // Aviso del plazo de pago: va abajo de la barra, separado por una linea (no compite con el total ni con el boton).
  let holdNote: ReactNode = null;
  let holdIso: string | null = null;
  if (!cancelled && !isOrganizer) {
    if (me && me.status !== "waitlist" && (!me.paid || pending > 0) && me.holdExpiresAt) {
      holdIso = me.holdExpiresAt;
      holdNote = <>Paga en <HoldCountdown iso={me.holdExpiresAt} /> (antes de las {time12Label(me.holdExpiresAt)}) o perderás {pluralizeEs(me.paid ? pending : seatCount, "tu entrada", "tus entradas")}.</>;
    }
  }

  const Title = titleLevel === 2 ? "h2" : "h1";
  const totalSeats = lockedSeats ?? (verifying ? Math.max(0, seatCount - covered) : me?.paid ? (pending > 0 ? pending : Math.min(extraCount, Math.max(1, extraMax))) : Math.max(1, seatCount));
  const buying = !statusOnly && (lockedSeats !== undefined || verifying || (me ? me.status !== "waitlist" && me.receiptStatus !== "pending" : left > 0));
  const reservation = (!isDesktop || cta) && (
    <section aria-label="Reserva" className={cn(
      "border",
      isDesktop ? "rounded-lg border-night-border bg-night-lowest p-card-pad" : cn(PAGE_NARROW, "sticky bottom-0 border-night-high bg-night-container px-page-h py-4"),
    )}>
      <div className="flex flex-col gap-3 lg:gap-4">
        {isDesktop && buying && (
          <NightHeading level={2}>Reserva tu cupo</NightHeading>
        )}
        {(isDesktop ? buying : !statusOnly) && (
          <div className="order-first flex items-baseline justify-between lg:order-1 lg:pt-3">
            <InfoTitle>Total</InfoTitle>
            <PriceTag as="span">{verifying && totalSeats === 0 ? "—" : priceLabel(Number(match.pricePerPlayer) * totalSeats)}</PriceTag>
          </div>
        )}
        {cta}
        {(lockedSeats !== undefined || verifying) && (
          <p className="order-3 border-t border-night-border pt-3 text-center text-label font-semibold text-night-muted" role="status">
            {verifying && baseSeats > covered
              ? `Pago en verificación. Tienes ${baseSeats - covered} ${pluralizeEs(baseSeats - covered, "entrada extra reservada", "entradas extra reservadas")}: las pagas apenas se confirme.`
              : "Pago en verificación: te avisamos apenas se confirme."}
          </p>
        )}
        {holdNote && <p className="order-3 border-t border-night-border pt-3 text-center text-label font-semibold text-crimson">{holdNote}</p>}
      </div>
      {!isDesktop && <div className="h-safe-bottom" aria-hidden />}
    </section>
  );

  return (
    <div className="flex min-h-full flex-col">
      <MatchScreen
        title={match.title}
        titleAs={Title}
        badges={(
          <>
            {started && !hasEnded(match) && !cancelled && <Badge variant="neutral">En juego</Badge>}
            {(hasEnded(match) || match.status === "finished") && match.status !== "cancelled" && <Badge variant="muted">Finalizado</Badge>}
            {match.status === "cancelled" && <Badge variant="danger">Cancelado</Badge>}
            {left === 1 && !cancelled && !started && <Badge variant="danger">Última entrada</Badge>}
            {me?.paid && me.status === "confirmed" && !cancelled && <Badge variant="success">Inscrito</Badge>}
            {me?.status === "waitlist" && <Badge variant="neutral">Suplente</Badge>}
          </>
        )}
        aside={isDesktop ? reservation : null}
        main={(
            <>
            <div className="relative h-36 overflow-hidden rounded-lg bg-night-high lg:h-72">
              <VenueGallery venue={{ photos: coverPhotos(match) }} alt={`Cancha ${match.venue.name}`} className="h-full w-full" />
            </div>
            <MatchInfo match={match} organizer={{ name: organizerName, avatar: organizerAvatar, bio: match.organizerBio, isMe: isOrganizer }} />
            {match.description && (
              <InfoRow title="Descripción" className="border-t border-night-border pt-4">
                <span className="whitespace-pre-line">{match.description}</span>
              </InfoRow>
            )}
            <SquadList
              players={players}
              seatOf={seatOf}
              nextSeat={nextSeat}
              left={left}
              currentUserId={currentUserId}
              me={meUser ? { name: meUser.name, avatar: meUser.avatar } : undefined}
              cancelled={cancelled}
              canJoin={seatsPickable}
              selected={seatsSelected}
              selectionDeadline={holdIso}
              coveredSeats={verifying ? covered : undefined}
              mineHeld={!!me && me.status === "confirmed" && !isOrganizer && (!me.paid || pending > 0)}
              limitReached={seatsLimitReached}
              onToggle={toggleSeat}
              onRemoveGuest={() => changeHeld(-1)}
              busy={busy}
            />
            </>
          )}
      >
        {waitlist.length > 0 && (
          <SectionCard title="Suplentes" description="Entran por orden de llegada si alguien se baja.">
            <ul className="space-y-2">
              {waitlist.map((p, i) => (
                <PlayerRow key={p.userId} name={p.name} avatar={p.avatar} isMe={p.userId === currentUserId} number={i + 1} />
              ))}
            </ul>
          </SectionCard>
        )}
      </MatchScreen>

      {!isDesktop && reservation}

      {/* Plazos de los DEMAS: cuando vence el primero se refresca el partido y sus entradas se liberan para el resto. */}
      {otherHoldIso && <HoldExpiryWatcher key={otherHoldIso} iso={otherHoldIso} onExpire={() => { void refetch(); }} />}
      {/* Reserva sin pagar y sin comprobante enviado: al retroceder se avisa que falta completar el pago. */}
      {holdIso && me?.receiptStatus !== "pending" && <UnpaidLeaveGuard iso={holdIso} payPath={PLAY_ROUTES.pay(match)} />}
      {holdIso && <HoldExpiryWatcher iso={holdIso} onExpire={() => { noticeExpired(holdIso); void refetch(); setPicked([]); setExtraCount(1); }} />}

      <Dialog open={expiredOpen} onOpenChange={setExpiredOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Se acabó el tiempo</DialogTitle>
            <DialogDescription>No pagaste a tiempo y liberamos tus entradas para los demás jugadores. Si todavía quedan entradas, puedes volver a comprarlas.</DialogDescription>
          </DialogHeader>
          <Button className="w-full" onClick={() => setExpiredOpen(false)}>Entendido</Button>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title="¿Salir de la lista de suplentes?"
        confirmLabel="Salir"
        destructive
        onConfirm={onLeave}
      />
    </div>
  );
}

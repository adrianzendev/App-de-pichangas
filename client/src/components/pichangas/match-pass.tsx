import { useEffect, useRef, useState, type FormEvent, type ReactNode, useId } from "react";
import { surfaceClass } from "@/components/pichangas/surface";
import { useLocation } from "wouter";
import QRCode from "qrcode";
import {
  CalendarDays, CalendarPlus, CheckCircle2, Clock, MapPin, MessageSquare, Navigation, Search, Send, Share2,
  ShieldCheck, Ticket, Users, XCircle,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { NightIconButton, NightInput, NightTile } from "@/components/pichangas/night-controls";
import { NightBadge, NightEmpty, PitchButton } from "@/components/pichangas/night-ui";
import { RuleList } from "@/components/pichangas/rule-list";
import { TicketBox } from "@/components/pichangas/ticket-box";
import { GuestNamesEditor } from "@/components/pichangas/guest-names-editor";
import { GuestNamesDialog } from "@/components/pichangas/guest-names-dialog";
import { guestNamesComplete } from "@/lib/guest-names";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import {
  dayLabel, googleCalendarUrl, inviteMessage, mapsUrl,
  passNumber, spotsLeft, time12Label, timeRange12, useMatch, useMatchMessages, useSendMatchMessage,
  type MatchMessage,
} from "@/lib/pichangas";

interface MatchPassUser {
  id: string;
  name: string;
  avatar?: string | null;
}

interface MatchPassViewProps {
  matchId: string;
  me: MatchPassUser;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Cuenta regresiva hasta el pitazo: "03:42:15" o "2d 03:42:15". */
function useCountdown(iso: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const diff = new Date(iso).getTime() - now;
  const total = Math.max(0, Math.floor(diff / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return {
    started: diff <= 0,
    label: days > 0 ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

/** QR real (scannable) generado en el navegador a partir del contenido del pase, dentro de un marco de balon. */
function PassQr({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // 312px para que se vea nitido en pantallas 2x; negro sobre blanco es lo que mejor leen los lectores.
    QRCode.toDataURL(value, { width: 312, margin: 1, errorCorrectionLevel: "M" })
      .then((dataUrl) => { if (alive) setSrc(dataUrl); })
      .catch(() => { if (alive) setSrc(null); });
    return () => { alive = false; };
  }, [value]);

  return (
    <div className="flex size-56 items-center justify-center rounded-lg border border-night-border bg-white p-3">
      {src
        ? <img src={src} alt="Código QR de tu entrada" width={200} height={200} className="h-full w-full" />
        : <Ticket className="size-icon-xl text-night-muted" aria-hidden />}
    </div>
  );
}

// Pantalla que se abre al anotarse: el pase digital (QR para el portero) y el chat del equipo para coordinar la llegada.
export function MatchPassView({ matchId, me }: MatchPassViewProps) {
  const [, setLocation] = useLocation();
  const { data: match, isLoading, isError, refetch } = useMatch(matchId);
  const minePlayer = match?.players.find((p) => p.userId === me.id);
  const isMember = Boolean(minePlayer) || match?.organizerId === me.id;
  const [rulesOpen, setRulesOpen] = useState(false);
  const [namesDismissed, setNamesDismissed] = useState(false);
  // Ya pago con acompañantes y faltan sus nombres: se piden aqui, despues del pago (primero se paga, luego se completa la plantilla).
  const needsNames = !!minePlayer && !!minePlayer.paid && minePlayer.guests > 0 && !guestNamesComplete(minePlayer.guestNames, minePlayer.guests);
  const saveNames = useMutation({
    mutationFn: async (names: string[]) => (await apiRequest("PUT", `/api/matches/${matchId}/guest-names`, { guestNames: names })).json(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/matches") });
      toast({ title: "Nombres guardados", variant: "success" });
    },
    onError: (e) => toast({ variant: "destructive", title: "No pudimos guardar los nombres", description: e instanceof Error ? e.message : undefined }),
  });
  const countdown = useCountdown(match?.startsAt ?? new Date().toISOString());

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-content space-y-4 p-4 lg:p-0" aria-busy="true">
        <Skeleton className="h-40 w-full bg-night-container" />
        <Skeleton className="h-96 w-full bg-night-container" />
      </div>
    );
  }
  if (isError || !match) {
    return (
      <div className="mx-auto w-full max-w-content p-4">
        <NightEmpty
          icon={<Search className="size-icon-empty" />}
          title="No pudimos cargar tu pase"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={<PitchButton onClick={() => refetch()}>Reintentar</PitchButton>}
        />
      </div>
    );
  }
  if (!isMember) {
    return (
      <div className="mx-auto w-full max-w-content p-4">
        <NightEmpty
          icon={<Ticket className="size-icon-empty" />}
          title="No estás anotado en este partido"
          description="Anótate primero para ver tu pase y el chat del equipo."
          action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.match(match))}>Ver el partido</PitchButton>}
        />
      </div>
    );
  }

  // Comprobante enviado: el pase se abre cuando el administrador lo aprueba.
  if (minePlayer?.status === "confirmed" && !minePlayer.paid && minePlayer.receiptStatus === "pending" && match.organizerId !== me.id) {
    return (
      <div className="mx-auto w-full max-w-content p-4">
        <NightEmpty
          icon={<Clock className="size-icon-empty" />}
          title="Estamos verificando tu pago"
          description="Tu cupo está reservado. Apenas se confirme el comprobante, aquí aparece tu entrada."
          action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.match(match))}>Volver al partido</PitchButton>}
        />
      </div>
    );
  }

  // Primero se paga, luego esta el ticket: confirmado pero sin pago no ve el pase (el organizador no paga su propio partido).
  if (minePlayer?.status === "confirmed" && !minePlayer.paid && match.organizerId !== me.id) {
    return (
      <div className="mx-auto w-full max-w-content p-4">
        <NightEmpty
          icon={<Ticket className="size-icon-empty" />}
          title="Paga tu cupo para ver tu pase"
          description="El pase con QR y el chat del equipo se abren cuando tu pago está confirmado."
          action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.pay(match))}>Pagar y obtener mi pase</PitchButton>}
        />
      </div>
    );
  }

  const confirmed = minePlayer?.status === "confirmed";
  const waitlist = minePlayer?.status === "waitlist";
  const isOrganizer = match.organizerId === me.id;
  const cancelled = match.status === "cancelled";
  const finished = match.status === "finished";
  const left = spotsLeft(match);
  const number = passNumber(match.id, me.id);
  const confirmedPlayers = match.players.filter((p) => p.status === "confirmed");
  const waitlistCount = match.players.filter((p) => p.status === "waitlist").length;
  const passValue = `PICHANGA|pase:${number}|partido:${match.id}|jugador:${me.id}|${match.title}`;

  const status = cancelled
    ? { title: "Partido cancelado", icon: <XCircle className="size-icon-xl" aria-hidden />, tone: "muted" as const, copy: "El organizador canceló esta pichanga." }
    : finished
      ? { title: "Partido finalizado", icon: <CheckCircle2 className="size-icon-xl" aria-hidden />, tone: "muted" as const, copy: "Gracias por jugar. Nos vemos en la próxima." }
      : waitlist
        ? { title: "Estás de suplente", icon: <Clock className="size-icon-xl" aria-hidden />, tone: "orchid" as const, copy: "Si alguien se baja, ocupas su lugar y te avisamos." }
        : isOrganizer
          ? { title: "Organizas este partido", icon: <CheckCircle2 className="size-icon-xl" aria-hidden />, tone: "pitch" as const, copy: "Tu pase ya está listo para el ingreso." }
          : { title: "¡Cupo asegurado!", icon: <CheckCircle2 className="size-icon-xl" aria-hidden />, tone: "pitch" as const, copy: "Ya eres parte de la pichanga." };

  const share = async () => {
    const text = inviteMessage(match);
    if (typeof navigator !== "undefined" && navigator.share) {
      try { await navigator.share({ title: match.title, text }); } catch { /* el usuario cerró la hoja */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Invitación copiada", description: "Pégala en WhatsApp y arma tu pichanga." });
    } catch {
      toast({ variant: "destructive", title: "No pudimos copiar la invitación", description: text });
    }
  };

  const toneClass = status.tone === "pitch"
    ? "bg-pitch/15 text-pitch"
    : status.tone === "orchid"
      ? "bg-orchid/15 text-orchid"
      : "bg-night-high text-night-muted";

  const people = 1 + (minePlayer?.guests ?? 0);
  const guestsPending = !!minePlayer && minePlayer.guests > 0 && !guestNamesComplete(minePlayer.guestNames, minePlayer.guests);
  const stateChip = cancelled
    ? <NightBadge tone="muted">Cancelado</NightBadge>
    : finished
      ? <NightBadge tone="muted">Finalizado</NightBadge>
      : waitlist
        ? <NightBadge tone="accent">Suplente</NightBadge>
        : isOrganizer
          ? <NightBadge tone="pitch" className="whitespace-nowrap">Organizas este partido</NightBadge>
          : <NightBadge tone="pitch" className="whitespace-nowrap">Cupo confirmado</NightBadge>;

  // Nombres de los acompañantes: si faltan, van ARRIBA de todo (es lo unico que la persona tiene que hacer); si no, al final.
  const guestsBlock = !!minePlayer && minePlayer.guests > 0 && (
    <section className="space-y-2" aria-label="Acompañantes">
      {guestsPending && <p className="text-label font-bold text-crimson">Falta escribir el nombre de tus acompañantes.</p>}
      <GuestNamesEditor count={minePlayer.guests} saved={minePlayer.guestNames} saving={saveNames.isPending} onSave={(names) => saveNames.mutate(names)} />
    </section>
  );

  return (
    <div className="mx-auto w-full max-w-content space-y-section-gap p-4 lg:p-0">
      <div className="space-y-section-gap">
        {/* 1. Que partido es y cuanto falta */}
        <section className={cn(surfaceClass(), "overflow-hidden")} aria-label="Tu partido">
          {/* Franja fija arriba de la tarjeta: lo que falta para el partido (siempre en una linea, siempre en el mismo lugar). */}
          {!cancelled && !finished && (
            <div className="flex flex-col items-center justify-center bg-brand px-4 py-3 text-brand-on" role="timer" aria-label={countdown.started ? "El partido ya empezó" : `Empieza en ${countdown.label}`}>
              {countdown.started
                ? <span className="text-heading font-extrabold">Ya empezó</span>
                : <>
                    <span className="text-label font-bold uppercase">Empieza en</span>
                    <span className="whitespace-nowrap text-3xl font-extrabold tabular-nums">{countdown.label}</span>
                  </>}
            </div>
          )}
          <div className="space-y-3 p-4">
            <div>{stateChip}</div>
            <h1 className="text-heading font-extrabold uppercase text-night-text">{match.title}</h1>
          </div>
        </section>

        {guestsPending && guestsBlock}

        {/* 2. La entrada: lo unico que hay que mostrar el dia del partido */}
        <section className={cn(surfaceClass(), "flex flex-col items-center gap-3 p-5 text-center")} aria-label="Tu entrada">
          {cancelled || finished || waitlist ? (
            <div className={cn(surfaceClass("inset"), "flex w-full flex-col items-center justify-center gap-2 px-4 py-8")}>
              <span className={cn("flex size-14 items-center justify-center rounded-full", toneClass)} aria-hidden>{status.icon}</span>
              <p className="text-body font-bold text-night-text">{status.title}</p>
              <p className="max-w-xs text-label text-night-muted">{status.copy}</p>
              {waitlist && <p className="text-label font-bold text-night-text">Puesto {Math.max(1, confirmedPlayers.length)} en la fila</p>}
            </div>
          ) : (
            <>
              <h2 className="text-subheading font-bold text-night-text">Tu entrada</h2>
              <PassQr value={passValue} />
              <p className="text-body font-bold text-night-text">{me.name}</p>
              <p className="text-label text-night-muted">
                {people === 1 ? "Entra 1 persona" : `Entran ${people} personas (tú + ${people - 1})`} · Entrada #{number}
              </p>
              <p className="max-w-xs text-label text-night-muted">Muestra este código en la entrada de {match.venue.name} para recibir tu chaleco.</p>
            </>
          )}
        </section>

        {/* 3. Cuando y donde */}
        <section className={cn(surfaceClass(), "space-y-4 p-4")} aria-label="Cuándo y dónde">
          <div className="flex items-start gap-3">
            <CalendarDays className="size-icon-lg shrink-0 text-night-muted" aria-hidden />
            <div>
              <p className="text-body font-bold text-night-text">{dayLabel(match.startsAt)} · {timeRange12(match.startsAt, match.durationMinutes)}</p>
              <p className="text-label text-night-muted">{match.durationMinutes} minutos de juego</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <MapPin className="size-icon-lg shrink-0 text-night-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-body font-bold text-night-text">{match.venue.name}</p>
              <p className="text-label text-night-muted">{match.venue.address ?? match.venue.district}{match.venue.address ? ` (${match.venue.district})` : ""}</p>
            </div>
            <a
              href={mapsUrl(match.venue)}
              target="_blank"
              rel="noreferrer"
              className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-pitch px-4 text-label font-bold text-pitch-on transition-colors duration-fast hover:bg-pitch-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch"
            >
              <Navigation className="size-icon-sm" aria-hidden />
              Cómo llegar
            </a>
          </div>
        </section>

        {!guestsPending && guestsBlock}

        {/* 4. Acciones */}
        <section className="grid grid-cols-3 gap-2" aria-label="Acciones del partido">
          <NightTile icon={<CalendarPlus className="size-icon-lg" />} label="Calendario" href={googleCalendarUrl(match)} />
          <NightTile icon={<Share2 className="size-icon-lg" />} label="Invitar" onClick={share} />
          <NightTile icon={<ShieldCheck className="size-icon-lg" />} label="Reglamento" onClick={() => setRulesOpen(true)} />
        </section>
      </div>

      <GuestNamesDialog
        open={needsNames && !namesDismissed}
        count={minePlayer?.guests ?? 0}
        initial={minePlayer?.guestNames}
        onCancel={() => setNamesDismissed(true)}
        onConfirm={(names) => saveNames.mutate(names)}
      />

      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="border-night-highest bg-night text-night-text">
          <DialogHeader>
            <DialogTitle className="text-night-text">Reglamento del encuentro</DialogTitle>
            <DialogDescription className="text-night-muted">Reglas de la pichanga de {match.venue.name}.</DialogDescription>
          </DialogHeader>
          <RuleList startsAt={match.startsAt} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

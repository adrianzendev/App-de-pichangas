import { ItemTitle } from "@/components/ui/item-title";
import { Badge } from "@/components/ui/badge";
import { invalidateMatches } from "@/lib/query-keys";
import { useEffect, useState } from "react";
import { MatchWhen } from "@/components/pichangas/match-bits";
import { MatchInfo } from "@/components/pichangas/match-info";
import { useLocation } from "wouter";
import QRCode from "qrcode";
import {
  CalendarPlus, Download, CheckCircle2, Clock, Info, Share2,
  ChevronDown, ShieldCheck, Ticket, XCircle,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NightListRow, NightTile } from "@/components/pichangas/night-controls";
import { NightEmpty } from "@/components/pichangas/night-ui";
import { LoadError, NightSkeleton, NightScreen } from "@/components/pichangas/night-states";
import { ticketStatus } from "@/components/pichangas/ticket-row";
import { RuleList } from "@/components/pichangas/rule-list";
import { GuestNamesEditor } from "@/components/pichangas/guest-names-editor";
import { downloadTicketImage, shareTicketImage, type TicketImage } from "@/lib/download-ticket";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MQ } from "@/lib/breakpoints";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import { pluralizeEs } from "@/lib/pluralize";
import { copyWithToast } from "@/lib/clipboard";
import { LIMA_TZ } from "@/lib/date-format";
import {
  googleCalendarUrl, inviteMessage,
  passNumber, timeRange12, useMatch, venueAddressText, type MatchDetail,
} from "@/lib/pichangas";
import { Button } from "@/components/ui/button";

interface MatchPassUser {
  id: string;
  name: string;
  avatar?: string | null;
}

interface MatchPassViewProps {
  matchId: string;
  me: MatchPassUser;
}

/** Genera el código de acceso a partir del contenido del pase. */
function PassQr({ value, onDownload }: { value: string; onDownload?: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    // 312px para que se vea nitido en pantallas 2x; negro sobre blanco es lo que mejor leen los lectores.
    QRCode.toDataURL(value, { width: 312, margin: 1, errorCorrectionLevel: "M" })
      .then((dataUrl) => { if (alive) setSrc(dataUrl); })
      .catch(() => { if (alive) { setSrc(null); setFailed(true); } });
    return () => { alive = false; };
  }, [value, attempt]);

  if (failed) {
    return (
      <div role="alert" className="flex min-h-56 w-56 flex-col items-center justify-center gap-3 rounded-lg border border-night-border bg-night-lowest p-3 text-center">
        <p className="text-label font-semibold text-night-text">No pudimos generar el código QR</p>
        <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Reintentar</Button>
        {onDownload && <Button variant="secondary" onClick={onDownload}>Descargar entrada</Button>}
      </div>
    );
  }
  return (
    <div className="flex aspect-square w-full max-w-72 items-center justify-center bg-night-lowest">
      {src
        ? <img src={src} alt="Código QR de tu entrada" width={312} height={312} className="h-full w-full" />
        : <span className="sr-only" role="status">Generando tu código QR…</span>}
    </div>
  );
}

// Pantalla que se abre al anotarse: el pase digital (QR para el portero) y el chat del equipo para coordinar la llegada.
export function MatchPassView({ matchId, me }: MatchPassViewProps) {
  const [, setLocation] = useLocation();
  const { data: match, isLoading, isError, refetch, isRefetching } = useMatch(matchId);
  const minePlayer = match?.players.find((p) => p.userId === me.id);
  const isMember = Boolean(minePlayer) || match?.organizerId === me.id;
  // Compra adicional: los entradas extra aun sin pagar no cuentan en la entrada ni en los nombres hasta que se paguen.
  const paidGuests = minePlayer ? minePlayer.guests - (minePlayer.paid ? (minePlayer.pendingSeats ?? 0) : 0) : 0;
  const [rulesOpen, setRulesOpen] = useState(false);
  const [editingNames, setEditingNames] = useState(false);
  const isDesktop = useMediaQuery(MQ.lg);
  // Varias entradas en celular: cual esta desplegada (-1 = ninguna).
  const [openSeat, setOpenSeat] = useState(0);
  const saveNames = useMutation({
    mutationFn: async (names: string[]): Promise<{ guestNames: string[] }> =>
      (await apiRequest("PUT", `/api/matches/${matchId}/guest-names`, { guestNames: names })).json(),
    onSuccess: ({ guestNames }) => {
      setEditingNames(false);
      queryClient.setQueryData<MatchDetail>([`/api/matches/${matchId}`], (current) => current && ({
        ...current,
        players: current.players.map((player) => player.userId === me.id ? { ...player, guestNames } : player),
      }));
      void invalidateMatches(queryClient);
      toast({ title: "Nombres guardados", variant: "success" });
    },
    onError: (e) => toast({ variant: "destructive", title: "No pudimos guardar los nombres", description: e instanceof Error ? e.message : undefined }),
  });

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-content lg:max-w-none space-y-4 px-page-h py-4 lg:px-0" aria-busy="true" aria-live="polite">
        <span className="sr-only">Cargando tu entrada…</span>
        <NightSkeleton className="h-40 w-full" />
        <NightSkeleton className="h-96 w-full" />
      </div>
    );
  }
  if (isError || !match) {
    return (
      <NightScreen>
        <LoadError title="No pudimos cargar tu entrada" onRetry={() => void refetch()} retrying={isRefetching} />
      </NightScreen>
    );
  }
  if (!isMember) {
    return (
      <NightScreen>
        <NightEmpty
          icon={<Ticket className="size-icon-empty" />}
          title="No estás inscrito en este partido"
          description="Inscríbete primero para ver tu entrada y el chat del equipo."
          action={<Button onClick={() => setLocation(PLAY_ROUTES.match(match))}>Ver el partido</Button>}
        />
      </NightScreen>
    );
  }

  // Comprobante enviado: el pase se abre cuando el administrador lo aprueba.
  if (minePlayer?.status === "confirmed" && !minePlayer.paid && minePlayer.receiptStatus === "pending" && match.organizerId !== me.id) {
    return (
      <NightScreen>
        <NightEmpty
          icon={<Clock className="size-icon-empty" />}
          title="Estamos verificando tu pago"
          description="Tu entrada está reservada. Apenas se confirme el comprobante, aquí aparece tu entrada."
          action={<Button onClick={() => setLocation(PLAY_ROUTES.match(match))}>Volver al partido</Button>}
        />
      </NightScreen>
    );
  }

  // Primero se paga, luego esta el ticket: confirmado pero sin pago no ve el pase (el organizador no paga su propio partido).
  if (minePlayer?.status === "confirmed" && !minePlayer.paid && match.organizerId !== me.id) {
    return (
      <NightScreen>
        <NightEmpty
          icon={<Ticket className="size-icon-empty" />}
          title="Paga tu entrada para verla"
          description="La entrada con QR y el chat del equipo se abren cuando tu pago está confirmado."
          action={<Button onClick={() => setLocation(PLAY_ROUTES.pay(match))}>Pagar y obtener mi entrada</Button>}
        />
      </NightScreen>
    );
  }

  const waitlist = minePlayer?.status === "waitlist";
  const isOrganizer = match.organizerId === me.id;
  const cancelled = match.status === "cancelled";
  const finished = match.status === "finished";
  const number = passNumber(match.id, me.id);
  const confirmedPlayers = match.players.filter((p) => p.status === "confirmed");
  const passValue = `PICHANGA|pase:${number}|partido:${match.id}|jugador:${me.id}|${match.title}`;

  const status = cancelled
    ? { title: "Partido cancelado", icon: <XCircle className="size-icon-xl" aria-hidden />, tone: "muted" as const, copy: "El anfitrión canceló esta pichanga." }
    : finished
      ? { title: "Partido finalizado", icon: <CheckCircle2 className="size-icon-xl" aria-hidden />, tone: "muted" as const, copy: "Gracias por jugar. Nos vemos en la próxima." }
      : waitlist
        ? { title: "Estás de suplente", icon: <Clock className="size-icon-xl" aria-hidden />, tone: "orchid" as const, copy: "Si alguien se baja, ocupas su lugar y te avisamos." }
        : isOrganizer
          ? { title: "Eres el anfitrión de este partido", icon: <CheckCircle2 className="size-icon-xl" aria-hidden />, tone: "pitch" as const, copy: "Tu entrada ya está lista para el ingreso." }
          : { title: "¡Entrada asegurada!", icon: <CheckCircle2 className="size-icon-xl" aria-hidden />, tone: "pitch" as const, copy: "Ya eres parte de la pichanga." };

  const share = async () => {
    const text = inviteMessage(match);
    if (typeof navigator !== "undefined" && navigator.share) {
      try { await navigator.share({ title: match.title, text }); } catch { /* el usuario cerró la hoja */ }
      return;
    }
    await copyWithToast(text, { title: "Invitación copiada", description: "Pégala en WhatsApp y arma tu pichanga." }, "No pudimos copiar la invitación");
  };

  const ticketData = (name: string, ticketNumber: string, qrValue: string, guestSeat?: number): TicketImage => ({
    title: match.title,
    venue: match.venue.name,
    // Sin repetir: la direccion suele traer ya el distrito.
    address: Array.from(new Set([venueAddressText(match.venue), match.venue.district].filter(Boolean).flatMap((s) => String(s).split(",").map((p) => p.trim())).filter(Boolean))).join(", "),
    date: new Date(match.startsAt).toLocaleDateString("es-PE", { timeZone: LIMA_TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    time: timeRange12(match.startsAt, match.durationMinutes),
    role: guestSeat || !isOrganizer ? "Inscrito" : "Anfitrión",
    name,
    people: "Entra 1 persona",
    number: ticketNumber,
    qrValue,
    fileName: `entrada-${match.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}${guestSeat ? `-acompanante-${guestSeat}` : ""}.pdf`,
  });
  const download = (name: string, ticketNumber: string, qrValue: string, guestSeat?: number) =>
    downloadTicketImage(ticketData(name, ticketNumber, qrValue, guestSeat))
      .catch(() => toast({ variant: "destructive", title: "No pudimos descargar tu entrada" }));
  const send = (name: string, ticketNumber: string, qrValue: string, guestSeat?: number) =>
    shareTicketImage(ticketData(name, ticketNumber, qrValue, guestSeat))
      .catch(() => toast({ variant: "destructive", title: "No pudimos enviar tu entrada" }));
  const downloadHolder = () => download(me.name, number, passValue);

  const toneClass = status.tone === "pitch"
    ? "bg-pitch/15 text-pitch"
    : status.tone === "orchid"
      ? "bg-orchid/15 text-orchid"
      : "bg-night-high text-night-muted";

  // Etiqueta de estado: el mismo mapa que la fila de Mis entradas (ticketStatus). El anfitrion se identifica como tal mientras el partido sigue vigente.
  const st = ticketStatus(match, minePlayer);
  const showQr = !cancelled && !finished && !waitlist;
  const stateChip = <Badge variant={!showQr || (st.label === "Inscrito" && !isOrganizer) ? st.tone : "brand"}>
    {isOrganizer && st.label === "Inscrito" ? "Anfitrión" : st.label}
  </Badge>;

  // Nombres de los acompañantes: opcionales. Nunca se piden solos; se agregan desde el boton del final.
  const guestsBlock = !!minePlayer && paidGuests > 0 && (
    <section aria-label="Acompañantes">
      <GuestNamesEditor count={paidGuests} saved={minePlayer.guestNames} saving={saveNames.isPending} onSave={(names) => saveNames.mutate(names)} />
    </section>
  );

  const renderPass = (name: string, qrValue: string, onDownload: () => void, guestSeat?: number) => (
    <section className="grid overflow-hidden rounded-lg border border-night-border bg-night-lowest lg:grid-cols-7" aria-label={guestSeat ? `Entrada de ${name}` : "Tu entrada"}>
      <div className="min-w-0 space-y-5 bg-night-low p-5 lg:col-span-4 lg:p-8 xl:space-y-6 xl:p-10">
        <div className="space-y-2">
          <div>{guestSeat ? <Badge variant="success">Inscrito</Badge> : stateChip}</div>
          <h2 className="break-words text-heading font-bold text-night-text">{match.title}</h2>
          <p className="break-words text-subheading font-semibold text-night-muted">{name}</p>
        </div>
        <MatchInfo layout="pass" match={match} organizer={{ name: match.organizerName, avatar: match.organizerAvatar, bio: match.organizerBio, isMe: isOrganizer }} />
      </div>

      <div className="flex min-w-0 flex-col items-center justify-center gap-4 p-5 text-center lg:col-span-3 lg:p-8">
        {!showQr ? (
          <div className="flex w-full flex-col items-center justify-center gap-2 py-4">
            <span className={cn("flex size-14 items-center justify-center rounded-full", toneClass)} aria-hidden>{status.icon}</span>
            <ItemTitle as="p">{status.title}</ItemTitle>
            <p className="max-w-xs text-label text-night-muted">{status.copy}</p>
            {waitlist && <p className="text-label font-semibold text-night-text">Puesto {Math.max(1, confirmedPlayers.length)} en la fila</p>}
          </div>
        ) : (
          <PassQr value={qrValue} onDownload={onDownload} />
        )}
      </div>
    </section>
  );

  // Acciones del partido; con varias entradas cada una se descarga desde su propia tarjeta.
  const actionsSection = (withDownload: boolean, narrow = false) => (
    <section
      className={cn("grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2", !narrow && "lg:flex lg:[&>*]:flex-1")}
      aria-label="Acciones del partido"
    >
      {withDownload && showQr && <NightTile icon={<Download className="size-icon-lg" />} label="Descargar" onClick={downloadHolder} />}
      <NightTile icon={<Info className="size-icon-lg" />} label="Detalles" onClick={() => setLocation(PLAY_ROUTES.match(match))} />
      <NightTile icon={<CalendarPlus className="size-icon-lg" />} label="Calendario" href={googleCalendarUrl(match)} />
      <NightTile icon={<Share2 className="size-icon-lg" />} label="Invitar" onClick={share} />
      <NightTile icon={<ShieldCheck className="size-icon-lg" />} label="Reglamento" onClick={() => setRulesOpen(true)} />
    </section>
  );

  const rulesDialog = (
    <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
      <DialogContent className="border-night-highest bg-night text-night-text">
        <DialogHeader>
          <DialogTitle className="text-night-text">Reglamento del encuentro</DialogTitle>
          <DialogDescription className="text-night-muted">Reglas de la pichanga de {match.venue.name}.</DialogDescription>
        </DialogHeader>
        <RuleList startsAt={match.startsAt} />
      </DialogContent>
    </Dialog>
  );

  // Entradas del usuario (la suya y las de sus acompañantes ya pagados): el partido se muestra una sola vez y cada persona
  // tiene su entrada. Una sola: tarjeta con el QR. Varias: en celular lista que se despliega; en escritorio todas a la vista.
  const multi = showQr && (!!minePlayer?.paid || isOrganizer);
  const seats = multi
    ? [
        { key: "holder", label: me.name, hint: "Tu entrada", ticketNumber: number, qr: passValue, guestSeat: undefined as number | undefined },
        ...Array.from({ length: paidGuests }, (_, index) => {
          const guestSeat = index + 1;
          const saved = minePlayer?.guestNames?.[index]?.trim();
          return {
            key: `guest-${guestSeat}`,
            label: saved || `Acompañante ${guestSeat}`,
            hint: saved ? "Acompañante" : "Acompañante · sin nombre",
            ticketNumber: `${number}-${guestSeat}`,
            qr: `PICHANGA|pase:${number}-${guestSeat}|partido:${match.id}|jugador:${me.id}|acompanante:${guestSeat}|${match.title}`,
            guestSeat,
          };
        }),
      ]
    : [];

  const seatActions = (s: (typeof seats)[number]) => (
    <div className="grid w-full grid-cols-2 gap-2">
      <Button onClick={() => download(s.label, s.ticketNumber, s.qr, s.guestSeat)}>Descargar</Button>
      <Button variant="secondary" onClick={() => send(s.label, s.ticketNumber, s.qr, s.guestSeat)}>Enviar</Button>
    </div>
  );
  const seatHead = (s: (typeof seats)[number]) => (
    <>
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-night-high text-label font-semibold text-night-text">
        {s.guestSeat ? s.guestSeat : "Tú"}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-body font-semibold text-night-text">{s.label}</span>
        <span className="block text-caption text-night-muted">{s.hint} · N.° {s.ticketNumber}</span>
      </span>
    </>
  );

  const seatsBlock = (
    <section className="space-y-section-gap" aria-label="Entradas">
      {isDesktop || seats.length === 1 ? (
        <div className={cn("grid gap-section-gap", seats.length > 1 && "xl:grid-cols-2")}>
          {seats.map((s) => (
            <section key={s.key} aria-label={`Entrada de ${s.label}`} className="flex flex-col items-center gap-4 rounded-lg border border-night-border bg-night-lowest p-5">
              <div className="flex w-full items-center gap-3">{seatHead(s)}</div>
              <PassQr value={s.qr} onDownload={() => download(s.label, s.ticketNumber, s.qr, s.guestSeat)} />
              {seatActions(s)}
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-1 rounded-lg border border-night-border bg-night-lowest p-2">
          {seats.map((s, index) => {
            const open = openSeat === index;
            return (
              <div key={s.key}>
                <NightListRow
                  expanded={open}
                  icon={<span className="text-label font-semibold text-night-text">{s.guestSeat ?? "Tú"}</span>}
                  title={s.label}
                  subtitle={`${s.hint} · N.° ${s.ticketNumber}`}
                  meta={<ChevronDown className={cn("size-icon-md text-night-muted transition-transform duration-fast", open && "rotate-180")} aria-hidden />}
                  onClick={() => setOpenSeat(open ? -1 : index)}
                />
                {open && (
                  <div className="flex flex-col items-center gap-4 px-1 pb-4 pt-2">
                    <PassQr value={s.qr} onDownload={() => download(s.label, s.ticketNumber, s.qr, s.guestSeat)} />
                    {seatActions(s)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {paidGuests > 0 && (editingNames ? guestsBlock : (
        <Button variant="secondary" onClick={() => setEditingNames(true)}>
          {pluralizeEs(paidGuests, "Poner nombre", "Poner nombres")} (opcional)
        </Button>
      ))}
    </section>
  );

  if (multi) {
    const summary = (
      <section className="space-y-4 rounded-lg border border-night-border bg-night-lowest p-5" aria-label="Partido">
        <div className="space-y-2">
          <div>{stateChip}</div>
          <h2 className="break-words text-heading font-bold text-night-text">{match.title}</h2>
        </div>
        <MatchInfo layout="pass" match={match} organizer={{ name: match.organizerName, avatar: match.organizerAvatar, bio: match.organizerBio, isMe: isOrganizer }} />
      </section>
    );
    return (
      <div className="mx-auto w-full max-w-content lg:max-w-none px-page-h py-4 lg:px-0">
        {isDesktop ? (
          <div className="grid grid-cols-2 items-start gap-section-gap">
            <div className="space-y-section-gap">{summary}{actionsSection(false, true)}</div>
            <div>{seatsBlock}</div>
          </div>
        ) : (
          <div className="space-y-section-gap">{summary}{seatsBlock}{actionsSection(false)}</div>
        )}
        {rulesDialog}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-content lg:max-w-none space-y-section-gap px-page-h py-4 lg:px-0">
      <div className="space-y-section-gap">
        {renderPass(me.name, passValue, downloadHolder)}

        {/* Una entrada por acompañante pagado, tenga o no nombre. */}
        {showQr && minePlayer?.paid && Array.from({ length: paidGuests }, (_, index) => {
          const guestSeat = index + 1;
          const name = minePlayer.guestNames?.[index]?.trim() || `Acompañante ${guestSeat}`;
          const guestNumber = `${number}-${guestSeat}`;
          const guestQr = `PICHANGA|pase:${guestNumber}|partido:${match.id}|jugador:${me.id}|acompanante:${guestSeat}|${match.title}`;
          const downloadGuest = () => download(name, guestNumber, guestQr, guestSeat);
          return (
            <div className="space-y-2" key={guestSeat}>
              {renderPass(name, guestQr, downloadGuest, guestSeat)}
              <NightTile icon={<Download className="size-icon-lg" />} label={`Descargar entrada de ${name}`} onClick={downloadGuest} />
            </div>
          );
        })}

        {actionsSection(true)}
        {paidGuests > 0 && (editingNames ? guestsBlock : (
          <Button variant="secondary" onClick={() => setEditingNames(true)}>
            {pluralizeEs(paidGuests, "Nombre del acompañante", "Nombres de los acompañantes")} (opcional)
          </Button>
        ))}
      </div>

      {rulesDialog}
    </div>
  );
}

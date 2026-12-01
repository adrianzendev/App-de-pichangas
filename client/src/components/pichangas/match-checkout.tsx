import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Check, Clock, Copy, Info, X } from "lucide-react";
import { AttachField } from "@/components/ui/attach-field";
import { formatMinutes } from "@/components/pichangas/hold-countdown";
import { NightChip, NightEmpty, NightHeading, PitchButton } from "@/components/pichangas/night-ui";
import { NightIconButton, NightInput, NightLinkButton } from "@/components/pichangas/night-controls";
import { DetailSkeleton, LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { SplitLayout } from "@/components/pichangas/split-layout";
import { surfaceClass } from "@/components/pichangas/surface";
import { toast } from "@/hooks/use-toast";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MQ } from "@/lib/breakpoints";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import { hasStarted, priceLabel, seatsFromSearch, spotsLeft, useJoinLeave, useMatch, usePaymentAccounts, useSendReceipt } from "@/lib/pichangas";
import { copyWithToast } from "@/lib/clipboard";

const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"];
const RECEIPT_MAX_MB = 8;

/** Paso numerado del pago manual (1 Transfiere, 2 Adjunta el comprobante). */
function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3" aria-label={`Paso ${n}: ${title}`}>
      <div className="flex items-center gap-2">
        <span aria-hidden className="flex size-icon-lg items-center justify-center rounded-full bg-brand text-caption font-bold text-brand-on">{n}</span>
        <NightHeading level={2}>{title}</NightHeading>
      </div>
      {children}
    </section>
  );
}

/**
 * Conserva el último vencimiento del servidor para mostrar la expiración tras liberar la reserva.
 */
function useDeadlineCountdown(deadlineIso: string | undefined) {
  const serverEnd = useRef<number | null>(null);
  if (deadlineIso) serverEnd.current = Date.parse(deadlineIso);
  const end = serverEnd.current;
  const [left, setLeft] = useState<number | null>(() => end === null ? null : Math.max(0, Math.ceil((end - Date.now()) / 1000)));
  useEffect(() => {
    if (end === null) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [end]);
  return left;
}

interface MatchCheckoutViewProps {
  matchId: string;
  me: { id: string; name: string };
}

// Confirmar y pagar: transferencia a la cuenta de la plataforma + comprobante que revisa el administrador.
export function MatchCheckoutView({ matchId, me }: MatchCheckoutViewProps) {
  const [, setLocation] = useLocation();
  const isDesktop = useMediaQuery(MQ.lg);
  const { data: match, isLoading, isError, isFetching, refetch } = useMatch(matchId);
  const { join } = useJoinLeave(matchId);
  const mine = match?.players.find((p) => p.userId === me.id);
  const mineHold = mine?.holdExpiresAt ?? undefined;
  const lockLeft = useDeadlineCountdown(mineHold);
  const wanted = Math.min(Math.max(seatsFromSearch(window.location.search), 1), 6);

  // Entrar directo al pago (sin pasar por el detalle): los cupos se reservan aqui, para que el plazo sea real.
  // Al abrir el pago se revalida el partido: la copia guardada puede ser anterior a la compra y mostraria "Ya tienes tu entrada".
  useEffect(() => { void refetch(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const holdAsked = useRef(false);
  useEffect(() => {
    if (!match || holdAsked.current) return;
    if (mine) { holdAsked.current = true; return; }
    if (isFetching || spotsLeft(match) < wanted || hasStarted(match) || match.status === "cancelled" || match.status === "finished") return;
    holdAsked.current = true;
    join.mutate({ paid: false, guests: wanted - 1, requireSpots: true }, { onError: () => { void refetch(); } });
  }, [match, mine, isFetching, wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al vencer el plazo el servidor ya libero la reserva: se refresca para mostrar el estado real.
  useEffect(() => { if (lockLeft === 0) void refetch(); }, [lockLeft === 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const [file, setFile] = useState<File | null>(null);
  const receiptInput = useRef<HTMLInputElement>(null);
  const [accountId, setAccountId] = useState<string | undefined>();
  const { data: accounts = [], isLoading: accountsLoading } = usePaymentAccounts();
  const sendReceipt = useSendReceipt(matchId);
  // Vista previa del comprobante: una URL por archivo, liberada al cambiarlo o salir.
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const page = (node: ReactNode) => <div className="px-page-h py-4 lg:px-0">{node}</div>;
  if (isLoading) return page(<DetailSkeleton />);
  if (isError || !match) return page(<LoadError title="No pudimos cargar este partido" onRetry={() => refetch()} />);

  const back = (label: string, to: string) => (
    <PitchButton onClick={() => setLocation(to, { replace: true })}>{label}</PitchButton>
  );
  if (mine && mine.status === "confirmed" && mine.paid && (mine.pendingSeats ?? 0) === 0) {
    return page(<NightEmpty icon={<Check className="size-icon-empty" />} title="Ya tienes tu entrada" description="Tu pago está registrado y tu entrada lista." action={back("Ver mi entrada", PLAY_ROUTES.pass(match))} />);
  }
  if (mine && mine.status === "confirmed" && mine.receiptStatus === "pending") {
    return page(
      <NightEmpty
        icon={<Clock className="size-icon-empty" />}
        title="Estamos verificando tu pago"
        description="Recibimos tu comprobante. Tu entrada queda reservada y te avisamos apenas se confirme: ahí aparece tu entrada."
        action={back("Volver al partido", PLAY_ROUTES.match(match))}
      />,
    );
  }
  if (mine && mine.status === "waitlist") {
    return page(<NightEmpty icon={<Info className="size-icon-empty" />} title="Estás en la lista de suplentes" description="Pagas cuando te toque una entrada." action={back("Volver al partido", PLAY_ROUTES.match(match))} />);
  }
  if (match.status === "cancelled" || match.status === "finished") {
    return page(<NightEmpty icon={<Info className="size-icon-empty" />} title="Este partido ya no admite jugadores" action={back("Volver al partido", PLAY_ROUTES.match(match))} />);
  }
  if (lockLeft === 0) {
    return page(
      <NightEmpty
        icon={<Clock className="size-icon-empty" />}
        title="Se acabó el tiempo"
        description="No se cobró nada y tus entradas se liberaron para los demás. Vuelve al partido e inténtalo de nuevo."
        action={back("Volver al partido", PLAY_ROUTES.match(match))}
      />,
    );
  }
  if (!mineHold || lockLeft === null) {
    if (join.isPending || isFetching || (!holdAsked.current && !mine && !hasStarted(match) && spotsLeft(match) >= wanted)) {
      return page(<DetailSkeleton />);
    }
    return page(<NightEmpty
      icon={<Info className="size-icon-empty" />}
      title="No pudimos reservar tus entradas"
      description={join.error instanceof Error ? join.error.message : "Vuelve al partido para revisar la disponibilidad."}
      action={back("Volver al partido", PLAY_ROUTES.match(match))}
    />);
  }

  // Entradas de esta compra (?entradas=N desde el detalle): el total es la cuota por persona por cada entrada.
  // Si ya estoy anotado, mi cupo (y los de mis acompañantes) ya no cuentan como libres: se suman al tope.
  const owned = mine?.status === "confirmed" ? 1 + mine.guests : 0;
  // Compra adicional (ya pagaste tu inscripcion): se pagan solo los entradas extra pendientes.
  const extraPending = mine?.paid ? (mine.pendingSeats ?? 0) : 0;
  const seats = extraPending > 0 ? extraPending : owned;
  const price = Number(match.pricePerPlayer) * seats;
  const total = price;
  const lock = formatMinutes(lockLeft);

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!RECEIPT_TYPES.includes(f.type)) { toast({ variant: "destructive", title: "Formato no válido", description: "Adjunta una captura en JPG, PNG o WebP." }); return; }
    if (f.size > RECEIPT_MAX_MB * 1024 * 1024) { toast({ variant: "destructive", title: "La imagen pesa demasiado", description: `El máximo es ${RECEIPT_MAX_MB} MB.` }); return; }
    setFile(f);
  };
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const copyNumber = async () => {
    if (!account) return;
    await copyWithToast(account.accountNumber, { title: "Copiado", description: "Número de cuenta copiado.", variant: "success" });
  };
  const sendProof = () => {
    if (!file) return;
    sendReceipt.mutate(file, {
      onSuccess: () => toast({ title: "Comprobante enviado", description: "Te avisamos cuando se confirme tu pago.", variant: "success" }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos enviar el comprobante", description: e instanceof Error ? e.message : undefined }),
    });
  };

  const timer = (
    <span className="flex items-center gap-2 rounded-full bg-night-high px-3 py-1 text-label font-bold text-pitch" role="timer" aria-label={"Tiempo para pagar: " + lock}>
      <span className="size-2 rounded-full bg-pitch" aria-hidden />
      <span className="tabular-nums">{lock}</span>
    </span>
  );
  const rejected = mine?.receiptStatus === "rejected" && (
    <p role="alert" className="rounded-lg bg-error-bg p-3 text-label font-bold text-error-strong">Tu comprobante fue rechazado. Envía otro antes de que termine el tiempo.</p>
  );

  const steps = (
    <div className="space-y-section-gap" data-testid="pay-manual">
      <Step n={1} title={account ? "Transfiere por " + account.bankName : "Transfiere"}>
        {accountsLoading ? (
          <NightSkeleton className="h-32 w-full" />
        ) : accounts.length === 0 ? (
          <p className={cn(surfaceClass(), "p-card-pad text-label text-night-muted")}>Todavía no hay una cuenta de pago configurada. Contacta a soporte.</p>
        ) : (
          <>
            {accounts.length > 1 && (
              <div role="group" aria-label="Cuenta donde transferir" className="flex flex-wrap gap-2">
                {accounts.map((a) => (
                  <NightChip key={a.id} active={a.id === account?.id} onClick={() => setAccountId(a.id)}>{a.bankName}</NightChip>
                ))}
              </div>
            )}
            {account && (
              <div className="flex flex-col gap-4 rounded-lg bg-night-high p-card-pad sm:flex-row sm:items-stretch sm:gap-6">
                <div className="flex min-w-0 flex-col justify-center sm:pr-2">
                  <p className="text-label text-night-muted">Monto a transferir</p>
                  <p className="text-heading font-bold text-night-text">{priceLabel(total)}</p>
                </div>
                <div className="min-w-0 flex-1 space-y-2 sm:border-l sm:border-night-border sm:pl-6">
                  <div className="min-w-0">
                    <p className="text-label text-night-muted">Titular de la cuenta</p>
                    <p className="truncate text-body font-bold text-night-text">{account.accountHolder}</p>
                    <p className="truncate text-body font-bold text-night-text" data-testid="pay-account-number">{account.accountNumber}</p>
                  </div>
                  <PitchButton onClick={copyNumber}><Copy className="size-icon-md" aria-hidden />Copiar número</PitchButton>
                </div>
              </div>
            )}
          </>
        )}
      </Step>

      <Step n={2} title="Adjunta el comprobante">
        <NightInput
          id="pay-receipt" ref={receiptInput} type="file" accept={RECEIPT_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden data-testid="input-receipt"
          onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }}
        />
        {file && preview ? (
          <div className={cn(surfaceClass(), "flex items-center gap-3 p-3")}>
            <img src={preview} alt="Vista previa del comprobante" className="h-20 w-16 shrink-0 rounded-thumb bg-night-high object-contain" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-label font-bold text-night-text">{file.name}</p>
              <NightLinkButton onClick={() => receiptInput.current?.click()}>Cambiar imagen</NightLinkButton>
            </div>
            <NightIconButton aria-label="Quitar comprobante" onClick={() => setFile(null)}><X className="size-icon-md" aria-hidden /></NightIconButton>
          </div>
        ) : (
          <AttachField className="min-h-32 flex-col" onClick={() => receiptInput.current?.click()}>Adjuntar captura del pago</AttachField>
        )}
        <p className="text-caption text-night-muted">JPG, PNG o WebP · Máx. {RECEIPT_MAX_MB} MB</p>
      </Step>
    </div>
  );

  const submit = (
    <PitchButton className="w-full flex-1" isLoading={sendReceipt.isPending} disabled={!file || join.isPending} onClick={sendProof}>
      {sendReceipt.isPending ? "Enviando…" : "Enviar comprobante"}
    </PitchButton>
  );

  // Escritorio: misma rejilla que el detalle (SplitLayout). Pasos y envio a la izquierda; plazo y resumen a la derecha.
  if (isDesktop) {
    return (
      <SplitLayout
        main={(
          <>
            {rejected}
            {steps}
            <div className="space-y-2">
              {submit}
              {!file && <p className="text-center text-label text-night-muted">Adjunta la captura para continuar</p>}
            </div>
          </>
        )}
        aside={(
          <>
            <div className="flex items-center justify-between gap-3 rounded-full bg-night-high px-4 py-2 text-label text-night-muted">
              <span>Tiempo para completar el pago</span>
              {timer}
            </div>
            <section className="space-y-3 rounded-lg border border-night-border p-card-pad" aria-label="Resumen de la reserva">
              <h2 className="text-subheading font-semibold text-night-text">Resumen de la reserva</h2>
              <div>
                <p className="text-body font-semibold text-night-text">{match.title}</p>
                <p className="text-label text-night-muted">{seats} {seats === 1 ? "entrada" : "entradas"} × {priceLabel(Number(match.pricePerPlayer))}</p>
              </div>
              <div className="flex items-center justify-between border-t border-night-border pt-3">
                <p className="text-body font-semibold text-night-text">Total a pagar</p>
                <p className="text-heading font-bold text-night-text">{priceLabel(total)}</p>
              </div>
            </section>
            <p className="flex items-start gap-2 text-label text-night-muted">
              <Info className="size-icon-md shrink-0" aria-hidden />
              Tus cupos se mantienen reservados mientras revisamos tu comprobante.
            </p>
          </>
        )}
      />
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <div className="flex-1 space-y-section-gap px-page-h py-4">
        <div className="flex justify-end">{timer}</div>
        {rejected}
        {steps}
      </div>

      <div className="sticky bottom-0 border border-night-high bg-night-container px-page-h py-4">
        <div className="flex w-full items-center justify-between gap-4">
          <div>
            <p className="text-label font-bold text-night-muted">Total</p>
            <p className="text-subheading font-bold text-pitch">{priceLabel(total)}</p>
          </div>
          {submit}
        </div>
        {/* Zona segura del telefono (barra de gestos) bajo la barra. */}
        <div className="h-safe-bottom" aria-hidden />
      </div>
    </div>
  );
}

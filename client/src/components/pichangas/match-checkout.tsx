import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Check, Clock, Copy, Info, X } from "lucide-react";
import { AttachField } from "@/components/ui/attach-field";
import { formatMinutes } from "@/components/pichangas/hold-countdown";
import { NightChip, NightEmpty, NightHeading, PAGE_NARROW, PitchButton } from "@/components/pichangas/night-ui";
import { NightIconButton, NightLinkButton } from "@/components/pichangas/night-controls";
import { DetailSkeleton, LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { surfaceClass } from "@/components/pichangas/surface";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PLAY_ROUTES } from "@/lib/routes";
import { HOLD_MINUTES, priceLabel, seatsFromSearch, spotsLeft, useJoinLeave, useMatch, usePaymentAccounts, useSendReceipt } from "@/lib/pichangas";

// ───────────── Plazo y formato ─────────────
// El plazo para pagar es real: al reservar, el servidor guarda holdExpiresAt (10 min) y libera el cupo si no se paga a tiempo.
const LOCK_SECONDS = HOLD_MINUTES * 60; // plazo local mientras el servidor no responde con su limite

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
 * Cuenta regresiva para pagar: "09:42". Sigue el limite que fija el servidor (holdExpiresAt de la reserva); mientras no llega
 * usa un plazo local de `fallbackSeconds`. Una vez visto el limite del servidor no se reemplaza (si vence y la reserva se
 * libera, el contador se queda en 0 en vez de reiniciarse). Al llegar a 0 queda en 0.
 */
function useDeadlineCountdown(deadlineIso: string | undefined, fallbackSeconds: number) {
  const [fallbackEnd] = useState(() => Date.now() + fallbackSeconds * 1000);
  const serverEnd = useRef<number | null>(null);
  if (deadlineIso) serverEnd.current = Date.parse(deadlineIso);
  const end = serverEnd.current ?? fallbackEnd;
  const [left, setLeft] = useState(() => Math.max(0, Math.round((end - Date.now()) / 1000)));
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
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
  const { data: match, isLoading, isError, refetch } = useMatch(matchId);
  const { join } = useJoinLeave(matchId);
  const mineHold = match?.players.find((p) => p.userId === me.id)?.holdExpiresAt ?? undefined;
  const lockLeft = useDeadlineCountdown(mineHold, LOCK_SECONDS);

  // Entrar directo al pago (sin pasar por el detalle): los cupos se reservan aqui, para que el plazo sea real.
  // Al abrir el pago se revalida el partido: la copia guardada puede ser anterior a la compra y mostraria "Ya tienes tu entrada".
  useEffect(() => { void refetch(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const holdAsked = useRef(false);
  useEffect(() => {
    if (!match || holdAsked.current) return;
    if (match.players.some((p) => p.userId === me.id)) return;
    if (spotsLeft(match) === 0 || match.status === "cancelled" || match.status === "finished") return;
    holdAsked.current = true;
    const wanted = Math.min(Math.max(seatsFromSearch(window.location.search), 1), Math.max(1, spotsLeft(match)), 6);
    join.mutate({ paid: false, guests: wanted - 1 });
  }, [match, me.id]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const page = (node: ReactNode) => <div className={cn(PAGE_NARROW, "px-page-h py-4 lg:px-0")}>{node}</div>;
  if (isLoading) return page(<DetailSkeleton />);
  if (isError || !match) return page(<LoadError title="No pudimos cargar este partido" onRetry={() => refetch()} />);

  const back = (label: string, to: string) => (
    <PitchButton onClick={() => setLocation(to, { replace: true })}>{label}</PitchButton>
  );
  const mine = match.players.find((p) => p.userId === me.id);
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
  if (spotsLeft(match) === 0 && !mine) {
    return page(<NightEmpty icon={<Info className="size-icon-empty" />} title="Ya no quedan entradas" description="Puedes entrar de suplente desde el detalle del partido." action={back("Volver al partido", PLAY_ROUTES.match(match))} />);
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

  // Entradas de esta compra (?entradas=N desde el detalle): el total es la cuota por persona por cada entrada.
  // Si ya estoy anotado, mi cupo (y los de mis acompañantes) ya no cuentan como libres: se suman al tope.
  const owned = mine?.status === "confirmed" ? 1 + mine.guests : 0;
  // Compra adicional (ya pagaste tu inscripcion): se pagan solo los entradas extra pendientes.
  const extraPending = mine?.paid ? (mine.pendingSeats ?? 0) : 0;
  const seats = extraPending > 0 ? extraPending : Math.min(Math.max(seatsFromSearch(window.location.search), 1), Math.max(1, spotsLeft(match) + owned), 6);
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
    try { await navigator.clipboard.writeText(account.accountNumber); toast({ title: "Copiado", description: "Número de cuenta copiado.", variant: "success" }); }
    catch { toast({ variant: "destructive", title: "No pudimos copiar", description: account.accountNumber }); }
  };
  const sendProof = () => {
    if (!file) return;
    sendReceipt.mutate(file, {
      onSuccess: () => toast({ title: "Comprobante enviado", description: "Te avisamos cuando se confirme tu pago.", variant: "success" }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos enviar el comprobante", description: e instanceof Error ? e.message : undefined }),
    });
  };

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* Mismo ancho que la entrada (pase): columna de lectura centrada, tambien en escritorio. */}
      <div className={cn(PAGE_NARROW, "flex-1 space-y-section-gap px-page-h py-4 lg:px-0 lg:pb-6")}>
        <div className="flex justify-end">
          <span className="flex items-center gap-2 rounded-full bg-night-high px-3 py-1 text-label font-bold text-pitch" role="timer" aria-label={`Tiempo para pagar: ${lock}`}>
            <span className="size-2 rounded-full bg-pitch" aria-hidden />
            <span className="tabular-nums">{lock}</span>
          </span>
        </div>

        {mine?.receiptStatus === "rejected" && (
          <p role="alert" className="rounded-lg bg-error-bg p-3 text-label font-bold text-error-strong">Tu comprobante fue rechazado. Envía otro antes de que termine el tiempo.</p>
        )}

        <div className="space-y-section-gap" data-testid="pay-manual">
          <Step n={1} title="Transfiere">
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
                  <div className={cn(surfaceClass(), "space-y-3 p-card-pad")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-caption font-bold text-night-muted">{account.bankName} · {account.accountType}</p>
                        <p className="truncate text-body font-bold text-night-text" data-testid="pay-account-number">{account.accountNumber}</p>
                        <p className="truncate text-label text-night-muted">{account.accountHolder}</p>
                      </div>
                      <NightIconButton aria-label="Copiar número de cuenta" onClick={copyNumber}><Copy className="size-icon-md" aria-hidden /></NightIconButton>
                    </div>
                    <p className="text-label text-night-text">Monto a transferir: <span className="font-bold">{priceLabel(total)}</span></p>
                  </div>
                )}
              </>
            )}
          </Step>

          <Step n={2} title="Adjunta el comprobante">
            <input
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
              <AttachField onClick={() => receiptInput.current?.click()}>Adjuntar captura del pago</AttachField>
            )}
            <p className="text-caption text-night-muted">JPG, PNG o WebP · máx. {RECEIPT_MAX_MB} MB. Tu entrada se mantiene reservada mientras el administrador revisa el comprobante.</p>
          </Step>
        </div>
      </div>

      <div className={cn(PAGE_NARROW, "sticky bottom-0 border border-night-high bg-night-container px-page-h py-4 lg:rounded-lg lg:p-6")}>
        <div className="flex w-full items-center justify-between gap-4">
          <div>
            <p className="text-label font-bold text-night-muted">Total</p>
            <p className="text-subheading font-bold text-pitch">{priceLabel(total)}</p>
          </div>
          <PitchButton className="flex-1" isLoading={sendReceipt.isPending} disabled={!file || join.isPending} onClick={sendProof}>
            {sendReceipt.isPending ? "Enviando…" : "Enviar comprobante"}
          </PitchButton>
        </div>
        {/* Zona segura del telefono (barra de gestos) bajo la barra. */}
        <div className="h-safe-bottom lg:hidden" aria-hidden />
      </div>
    </div>
  );
}

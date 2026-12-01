import { cn } from "@/lib/utils";

interface PaymentTimerProps {
  /** Tiempo restante ya formateado ("08:42"). */
  time: string;
  className?: string;
}

/** Plazo para completar el pago: texto, divisor y la hora en una pildora de marca. Una sola fuente para escritorio y movil. */
export function PaymentTimer({ time, className }: PaymentTimerProps) {
  return (
    <div className={cn("flex items-center gap-3 rounded-lg border border-night-border bg-night-lowest px-4 py-3 text-label text-night-muted", className)}>
      <span className="flex-1">Tiempo para completar el pago</span>
      <span className="h-5 w-px bg-gray-300" aria-hidden />
      <span className="rounded-full bg-brand px-3 py-1 text-label font-bold tabular-nums text-brand-on" role="timer" aria-label={"Tiempo para pagar: " + time}>{time}</span>
    </div>
  );
}

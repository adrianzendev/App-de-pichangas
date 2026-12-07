import { cn } from "@/lib/utils";
import { CountdownTime } from "@/components/pichangas/hold-countdown";

interface PaymentTimerProps {
  seconds: number;
  className?: string;
}

/** Plazo para completar el pago: texto, divisor y la hora en negrita. Una sola fuente para escritorio y movil. */
export function PaymentTimer({ seconds, className }: PaymentTimerProps) {
  return (
    <div className={cn("flex items-center gap-3 rounded-lg bg-night-lowest px-4 py-3 text-label text-crimson", className)}>
      <span className="flex-1">Tiempo para completar el pago</span>
      <span className="h-5 w-px bg-gray-300" aria-hidden />
      <CountdownTime seconds={seconds} className="px-3 font-semibold" />
    </div>
  );
}

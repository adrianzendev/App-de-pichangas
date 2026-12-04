import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";
import { NightIconButton } from "@/components/pichangas/night-controls";
import { backTarget, leaveWith } from "@/lib/nav-origin";

/**
 * Cabecera de las pantallas completas del movil (detalle del partido, pago, pase): volver + titulo. UNA sola cabecera y UNA politica
 * de retroceso: va a la lista de origen (`backTarget`), nunca `history.back()` (que podria sacar de la app); y respeta el aviso de
 * salida de la pantalla (reserva sin pagar, `leaveWith`). El titulo es el h1 de la pantalla.
 */
export function MobileSubHeader({ title, onBack, children }: { title: string; /** Destino distinto del origen (p. ej. el partido desde el pago). */ onBack?: () => void; children?: ReactNode }) {
  const [, setLocation] = useLocation();
  return (
    <header className="sticky top-0 z-sticky flex h-16 items-center gap-2 bg-night/90 px-page-h shadow-night-bar">
      <NightIconButton aria-label="Volver" onClick={() => leaveWith(onBack ?? (() => setLocation(backTarget())))}>
        <ArrowLeft className="size-icon-lg" aria-hidden />
      </NightIconButton>
      <h1 className="min-w-0 flex-1 truncate text-body font-semibold text-night-text">{title}</h1>
      {children}
    </header>
  );
}

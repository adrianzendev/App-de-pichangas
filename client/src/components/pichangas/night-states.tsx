import type { ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { NightEmpty, PitchButton } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";

// Estados de carga y de error de /play: UNA fuente. Las pantallas no arman su propio "No pudimos cargar" ni sus esqueletos.
// Los esqueletos van en night-high (night-container es blanco sobre blanco y no se veria) y con el radio del contenido que reemplazan.

/**
 * Marco de un estado que ocupa toda la pantalla (error de carga, "se acabo el tiempo", "paga tu entrada"…): centra su contenido en
 * la ventana, en movil y en escritorio. Una sola fuente: las pantallas de partido lo consumen con `NightEmpty fill` o `LoadError fill`.
 */
export function ScreenState({ children }: { children: ReactNode }) {
  return <div className="flex min-h-empty-center flex-1 flex-col px-page-h py-4 lg:min-h-state-fill lg:px-0">{children}</div>;
}

/** Error de carga de una pantalla o lista: icono, texto comun y "Reintentar" (con spinner mientras reintenta). Nunca un esqueleto infinito. */
export function LoadError({ title = "No pudimos cargar esto", description = "Revisa tu conexión e inténtalo de nuevo.", onRetry, retrying, icon, fill }: {
  title?: string;
  description?: string;
  onRetry: () => void;
  retrying?: boolean;
  icon?: ReactNode;
  fill?: boolean;
}) {
  return (
    <NightEmpty
      tone="error"
      fill={fill}
      icon={icon ?? <WifiOff className="size-icon-empty" />}
      title={title}
      description={description}
      action={<PitchButton onClick={onRetry} isLoading={retrying}>Reintentar</PitchButton>}
    />
  );
}

/** Bloque de carga gris con el radio del contenido (por defecto rounded-lg, el de las tarjetas). */
export function NightSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn("rounded-lg bg-night-high", className)} />;
}

/** Esqueleto de una pantalla de detalle (partido, pago, pase): portada + titulo + bloques. aria-busy para lectores de pantalla. */
export function DetailSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-4", className)} aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <NightSkeleton className="h-48 w-full lg:h-72" />
      <NightSkeleton className="h-8 w-2/3" />
      <NightSkeleton className="h-24 w-full" />
      <NightSkeleton className="h-24 w-full" />
    </div>
  );
}

/** Esqueleto de una fila de Mis entradas (mismo alto y radio que TicketRow). */
export function TicketRowSkeleton() {
  return <NightSkeleton className="h-24 w-full" />;
}

/** Esqueleto de una fila de chat (avatar de 40px y dos lineas, como NightListRow). */
export function ChatRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-3 py-3" aria-hidden>
      <Skeleton className="size-10 shrink-0 rounded-full bg-night-high" />
      <div className="flex-1 space-y-2">
        <NightSkeleton className="h-4 w-2/3 rounded-row" />
        <NightSkeleton className="h-3 w-1/2 rounded-row" />
      </div>
    </div>
  );
}

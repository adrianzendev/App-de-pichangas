import { Navigation } from "lucide-react";
import { RING } from "@/components/pichangas/night-controls";
import { cn } from "@/lib/utils";
import { mapsUrl, type Venue } from "@/lib/pichangas";

/** Boton "Cómo llegar" (fondo blanco con borde negro): abre la cancha en Google Maps en una pestaña nueva. UNA sola pieza para el pase y el detalle. */
export function DirectionsButton({ venue, className }: { venue: Venue; className?: string }) {
  return (
    <a
      href={mapsUrl(venue)}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "relative flex h-8 shrink-0 items-center gap-1 rounded-full border border-pitch bg-night-lowest px-4 text-label font-bold text-night-text transition-colors duration-fast before:absolute before:-inset-y-1 before:inset-x-0 hover:bg-night-high",
        RING,
        className,
      )}
    >
      <Navigation className="size-icon-sm" aria-hidden />
      Cómo llegar
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  );
}

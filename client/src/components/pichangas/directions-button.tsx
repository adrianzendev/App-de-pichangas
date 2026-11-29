import { Navigation } from "lucide-react";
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
        "flex h-10 shrink-0 items-center gap-1 rounded-full border-2 border-pitch bg-night-lowest px-4 text-label font-bold text-night-text transition-colors duration-fast hover:bg-night-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch",
        className,
      )}
    >
      <Navigation className="size-icon-sm" aria-hidden />
      Cómo llegar
    </a>
  );
}

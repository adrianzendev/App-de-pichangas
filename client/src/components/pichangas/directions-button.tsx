import { Navigation } from "lucide-react";
import { NightCompactOutlineButton } from "@/components/pichangas/night-controls";
import { mapsUrl, type Venue } from "@/lib/pichangas";

/** Boton "Cómo llegar" (fondo blanco con borde negro): abre la cancha en Google Maps en una pestaña nueva. UNA sola pieza para el pase y el detalle. */
export function DirectionsButton({ venue, className }: { venue: Venue; className?: string }) {
  return (
    <NightCompactOutlineButton asChild className={className}>
      <a href={mapsUrl(venue)} target="_blank" rel="noreferrer">
        <Navigation aria-hidden />
        Cómo llegar
        <span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
    </NightCompactOutlineButton>
  );
}

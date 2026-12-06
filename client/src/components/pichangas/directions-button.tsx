import { Navigation } from "lucide-react";
import { NightCompactOutlineButton } from "@/components/pichangas/night-controls";
import { mapsUrl, type Venue } from "@/lib/pichangas";

/** Boton "Cómo llegar" (fondo blanco con borde negro): abre la cancha en Google Maps en una pestaña nueva. UNA sola pieza para el pase y el detalle. */
export function DirectionsButton({ venue, link, className }: { venue: Venue; /** Enlace propio del partido; si no hay, el de la cancha. */ link?: string | null; className?: string }) {
  return (
    <NightCompactOutlineButton asChild className={className}>
      <a href={link || mapsUrl(venue)} target="_blank" rel="noreferrer">
        <Navigation aria-hidden />
        Cómo llegar
        <span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
    </NightCompactOutlineButton>
  );
}

import { cn } from "@/lib/utils";

/** Posicion que se guarda en el perfil del jugador y que marca a un guardameta (arquero). */
export const GOALKEEPER_POSITION = "portero";
export const isGoalkeeper = (position?: string | null): boolean => position === GOALKEEPER_POSITION;

/**
 * Guante de guardameta: palma abierta (cuatro dedos y pulgar) con la munequera. Dibujo propio: ni lucide ni react-icons
 * traen guantes de arquero. Los guardametas lo llevan en una insignia amarilla sobre el avatar (AvatarBadge).
 */
export function GoalkeeperIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Guardameta" className={cn("size-icon-md shrink-0 text-night-muted", className)}>
      <title>Guardameta</title>
      <rect x="6" y="3.5" width="2.6" height="9" rx="1.3" />
      <rect x="9.2" y="1.5" width="2.6" height="11" rx="1.3" />
      <rect x="12.4" y="1.5" width="2.6" height="11" rx="1.3" />
      <rect x="15.6" y="3.5" width="2.6" height="9" rx="1.3" />
      <rect x="2.6" y="10" width="2.8" height="7" rx="1.4" transform="rotate(-28 4 13.5)" />
      <rect x="5.2" y="9" width="13" height="8.5" rx="3.2" />
      <rect x="6" y="18.6" width="11.4" height="3.4" rx="1" />
    </svg>
  );
}

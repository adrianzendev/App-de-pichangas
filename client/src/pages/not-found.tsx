import { Compass } from "lucide-react";
import { useLocation } from "wouter";
import { NightEmpty } from "@/components/pichangas/night-ui";
import { PLAY_ROUTES } from "@/lib/routes";
import { Button } from "@/components/ui/button";

// Ruta que no existe: mismo tema que /play (fondo claro, boton amarillo) y en español.
export default function NotFound() {
  const [, setLocation] = useLocation();
  return (
    <main id="contenido-principal" className="flex min-h-dvh flex-col bg-night font-satoshi text-night-text">
      <NightEmpty
        icon={<Compass className="size-icon-empty" />}
        title="Esa página no existe"
        description="Revisa el enlace o vuelve a buscar tu pichanga."
        action={<Button onClick={() => setLocation(PLAY_ROUTES.feed)}>Ir a las pichangas</Button>}
      />
    </main>
  );
}

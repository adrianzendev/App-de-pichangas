import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";
import { ANALYTICS_ENABLED, getConsent, loadPixel, setConsent } from "@/lib/pixel";

/** Aviso de analitica (Meta Pixel y Clarity): nada se carga hasta que la persona acepta. Rechazar es igual de visible que aceptar. */
export function ConsentBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ANALYTICS_ENABLED) return;
    if (getConsent() === null) setOpen(true);
    else loadPixel();
  }, []);

  if (!open) return null;
  const choose = (v: "granted" | "denied") => { setConsent(v); setOpen(false); };

  return (
    <section
      role="region"
      aria-label="Preferencias de privacidad"
      className="fixed inset-x-0 bottom-0 z-toast mx-auto mb-safe-bottom max-w-container p-3"
      data-testid="consent-banner"
    >
      <div className="rounded-lg border border-night-border bg-night p-4 shadow-modal">
        <p className="text-label text-night-text">
          Usamos cookies de analítica y publicidad (Meta, Clarity) para mejorar la app. Solo se activan si aceptas.{" "}
          <Link href={ROUTES.privacy} className="font-bold underline">Política de privacidad</Link>
        </p>
        <div className="mt-3 flex gap-2">
          <Button variant="night-secondary" size="default" className="flex-1" onClick={() => choose("denied")}>Rechazar</Button>
          <Button variant="pitch" size="default" className="flex-1" onClick={() => choose("granted")}>Aceptar</Button>
        </div>
      </div>
    </section>
  );
}

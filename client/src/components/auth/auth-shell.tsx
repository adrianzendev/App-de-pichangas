import type { ReactNode } from "react";
import { Link } from "wouter";
import { BrandLogo } from "@/components/brand-logo";
import { ROUTES } from "@/lib/routes";

// Cascarón de las pantallas de acceso (login, registro, recuperar, nueva contraseña, activar, callback): logo arriba y el
// formulario en la superficie del jugador (tema night). Un solo aspecto para todas.
// Movil: pantalla completa. Escritorio (md+): la misma pieza como tarjeta centrada.
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    // pt-safe-top: en la app nativa (edge-to-edge) el logo no debe quedar bajo la barra de estado; 0 en navegador.
    // Escritorio: la tarjeta va centrada en vertical y en horizontal.
    <div className="min-h-screen bg-night font-satoshi text-night-text pt-safe-top md:flex md:items-center md:justify-center md:p-4">
      <div className="mx-auto flex min-h-screen w-full max-w-form flex-col justify-center overflow-hidden bg-night-container md:min-h-0 md:rounded-sheet">
        {/* El logo lleva a la pagina principal (www.pichanguito.com). */}
        <Link href={ROUTES.root} aria-label="Pichanguito, ir al inicio" className="mt-6 inline-flex self-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:mt-8">
          <BrandLogo size="md" />
        </Link>
        <div className="flex flex-col gap-6 px-page-h pb-6 pt-7 md:pb-8 md:pt-8">
          {children}
        </div>
      </div>
    </div>
  );
}

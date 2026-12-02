import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

// Cascarón de las pantallas de acceso (login, registro, recuperar, nueva contraseña, activar, callback): logo arriba y el
// formulario en la superficie del jugador (tema night). Un solo aspecto para todas.
// Movil: pantalla completa. Escritorio (md+): la misma pieza como tarjeta centrada.
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    // pt-safe-top: en la app nativa (edge-to-edge) el logo no debe quedar bajo la barra de estado; 0 en navegador.
    // Escritorio: la tarjeta arranca siempre a la misma altura (no se centra en vertical): asi el logo y el titulo no saltan
    // entre pantallas de distinto alto (opciones, formulario, estado de "Revisa tu email").
    <div className="min-h-screen bg-night font-satoshi text-night-text pt-safe-top md:flex md:items-start md:justify-center md:p-4 md:pt-16">
      <div className="mx-auto flex min-h-screen w-full max-w-form flex-col overflow-hidden bg-night-container md:min-h-0 md:rounded-sheet">
        <BrandLogo size="md" className="mt-6 self-center md:mt-8" />
        <div className="flex flex-1 flex-col gap-6 px-4 pb-6 pt-7 sm:px-6 md:px-8 md:pb-8 md:pt-8">
          {children}
        </div>
      </div>
    </div>
  );
}

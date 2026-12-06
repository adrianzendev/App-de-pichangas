import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";

interface AuthLoadingProps {
  title: string;
  /** El titulo es el h1 de la pantalla (cuando no hay `AuthHeader` encima). */
  pageTitle?: boolean;
  hint?: string;
  /** Salida mientras se espera (p. ej. volver al inicio de sesion). */
  children?: ReactNode;
}

/** Espera de las pantallas de acceso: indicador, texto y salida opcional. */
export function AuthLoading({ title, pageTitle, hint, children }: AuthLoadingProps) {
  const TitleTag = pageTitle ? "h1" : "p";
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <Spinner size="lg" />
      <div className="flex flex-col gap-1">
        <TitleTag className={pageTitle ? "text-heading font-bold text-night-text" : "text-body text-night-muted"}>{title}</TitleTag>
        {hint && <p className="text-caption text-night-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

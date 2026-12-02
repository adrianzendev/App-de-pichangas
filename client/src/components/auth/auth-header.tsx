import type { ReactNode } from "react";

// Titulo + subtitulo centrados de las pantallas de acceso: una sola fuente para login, registro, recuperar, nueva y activar contraseña.
export function AuthHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-center">
      <h1 className="text-heading font-bold text-night-text">{title}</h1>
      {subtitle && <p className="text-body text-night-muted">{subtitle}</p>}
    </div>
  );
}

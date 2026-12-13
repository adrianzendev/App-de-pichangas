import type { ReactNode } from "react";
import { NightHeading } from "@/components/pichangas/night-ui";

// Titulo + subtitulo centrados de las pantallas de acceso. Regla: login y registro (pantallas de entrada) van solo con titulo; el subtitulo se usa donde da una instruccion que hace falta (recuperar, nueva contraseña, enlace invalido).
export function AuthHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-center">
      <NightHeading>{title}</NightHeading>
      {subtitle && <p className="text-body text-night-muted">{subtitle}</p>}
    </div>
  );
}

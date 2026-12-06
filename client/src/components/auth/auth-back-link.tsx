import { ArrowLeft } from "lucide-react";
import { NightLinkButton } from "@/components/pichangas/night-controls";

/** Enlace para retroceder en las pantallas de acceso ("Volver al inicio de sesión", "Otras formas de ingresar"). */
export function AuthBackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <NightLinkButton className="self-center" onClick={onClick}>
      <ArrowLeft className="size-icon-md" aria-hidden />
      {label}
    </NightLinkButton>
  );
}

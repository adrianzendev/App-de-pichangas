import { LinkButton } from "@/components/ui/link-button";
import { ArrowLeft } from "lucide-react";


/** Enlace para retroceder en las pantallas de acceso ("Volver al inicio de sesión", "Otras formas de ingresar"). */
export function AuthBackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <LinkButton className="self-center" onClick={onClick}>
      <ArrowLeft className="size-icon-md" aria-hidden />
      {label}
    </LinkButton>
  );
}

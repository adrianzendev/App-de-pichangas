import type { ReactNode } from "react";
import { Mail } from "lucide-react";
import { AuthHeader } from "@/components/auth/auth-header";
import { AuthMethodButton, AuthOutlineButton } from "@/components/auth/auth-outline-button";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { LegalLinks } from "@/components/auth/legal-links";

interface AuthMethodOptionsProps {
  title: string;
  emailLabel: string;
  onEmail: () => void;
  googleLabel: string;
  /** Pie: pregunta y boton hacia la otra pantalla (login <-> registro). */
  question: string;
  switchLabel: string;
  switchTestId: string;
  onSwitch: () => void;
  /** Contenido extra bajo los avisos legales (acceso rapido de desarrollo, errores). */
  children?: ReactNode;
}

/** Primer paso de login y registro: elegir correo o Google. */
export function AuthMethodOptions({ title, emailLabel, onEmail, googleLabel, question, switchLabel, switchTestId, onSwitch, children }: AuthMethodOptionsProps) {
  return (
    <>
      <AuthHeader title={title} />

      <div className="flex flex-col gap-3">
        <AuthMethodButton label={emailLabel} icon={<Mail className="size-icon-md" aria-hidden />} onClick={onEmail} data-testid="button-method-email" />
        <GoogleAuthButton label={googleLabel} />
      </div>

      <div className="mt-auto space-y-3 text-center">
        <p className="text-body text-night-muted">{question}</p>
        <AuthOutlineButton onClick={onSwitch} data-testid={switchTestId}>
          {switchLabel}
        </AuthOutlineButton>
      </div>
      <LegalLinks />
      {children}
    </>
  );
}

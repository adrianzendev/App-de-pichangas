import { Link } from "wouter";
import { ROUTES } from "@/lib/routes";

// Aviso de terminos y privacidad al pie de login y registro (las tiendas piden enlaces visibles antes de crear la cuenta).
export function LegalLinks() {
  const link = "rounded-sm font-semibold text-night-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch";
  return (
    <p className="text-center text-caption text-night-muted" data-testid="legal-links">
      Al continuar aceptas los{" "}
      <Link href={ROUTES.terms} className={link}>Términos de servicio</Link>
      {" "}y la{" "}
      <Link href={ROUTES.privacy} className={link}>Política de privacidad</Link>.
    </p>
  );
}

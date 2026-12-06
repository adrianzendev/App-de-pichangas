import type { ComponentPropsWithoutRef } from "react";
import { FieldError } from "@/components/ui/field-error";

// Error sobre el formulario de acceso (credenciales incorrectas, enlace vencido…): el mismo mensaje que bajo un campo.
export function AuthAlert(props: ComponentPropsWithoutRef<typeof FieldError>) {
  return <FieldError {...props} />;
}

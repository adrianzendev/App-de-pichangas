import { forwardRef } from "react";
import { NightField, NightInput, type NightInputProps } from "@/components/pichangas/night-controls";

type AuthEmailFieldProps = Omit<NightInputProps, "type" | "shape"> & { error?: string | null | false };

/** Campo de email de las pantallas de acceso. Recibe las props de `register("email")`. */
export const AuthEmailField = forwardRef<HTMLInputElement, AuthEmailFieldProps>(function AuthEmailField({ error, ...props }, ref) {
  return (
    <NightField label="Email" required error={error}>
      {(control) => (
        <NightInput ref={ref} type="email" placeholder="email@ejemplo.com" autoComplete="email" autoFocus data-testid="input-email" {...control} {...props} />
      )}
    </NightField>
  );
});

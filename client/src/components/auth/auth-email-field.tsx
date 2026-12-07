import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forwardRef } from "react";
import { type InputProps } from "@/components/ui/input";

type AuthEmailFieldProps = Omit<InputProps, "type" | "shape"> & { error?: string | null | false };

/** Campo de email de las pantallas de acceso. Recibe las props de `register("email")`. */
export const AuthEmailField = forwardRef<HTMLInputElement, AuthEmailFieldProps>(function AuthEmailField({ error, ...props }, ref) {
  return (
    <Field label="Email" required error={error}>
      {(control) => (
        <Input ref={ref} type="email" placeholder="email@ejemplo.com" autoComplete="email" autoFocus data-testid="input-email" {...control} {...props} />
      )}
    </Field>
  );
});

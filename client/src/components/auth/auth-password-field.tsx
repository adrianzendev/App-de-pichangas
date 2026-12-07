import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { NightInput, type NightInputProps } from "@/components/pichangas/night-controls";
import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/icon-button";

type AuthPasswordInputProps = Omit<NightInputProps, "type" | "shape"> & { toggleTestId?: string };

/** Campo de contraseña de las pantallas de acceso: `NightInput` con el boton mostrar/ocultar. Una sola pieza para login, registro y nueva contraseña. */
export const AuthPasswordInput = forwardRef<HTMLInputElement, AuthPasswordInputProps>(function AuthPasswordInput({ className, toggleTestId, ...props }, ref) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <NightInput ref={ref} type={show ? "text" : "password"} className={cn("pr-14", className)} {...props} />
      <IconButton
        variant="ghost"
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        data-testid={toggleTestId}
        onClick={() => setShow((v) => !v)}
        className="absolute right-1 top-1/2 -translate-y-1/2"
      >
        {show ? <EyeOff className="size-icon-md" aria-hidden /> : <Eye className="size-icon-md" aria-hidden />}
      </IconButton>
    </div>
  );
});

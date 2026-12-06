import { CURRENT_USER_KEY, CURRENT_USER_PATH } from "@/lib/query-keys";
import { PASSWORD_MIN } from "@shared/limits";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Mail, MailCheck } from "lucide-react";
import { useLocation } from "wouter";
import { queryClient } from "@/lib/queryClient";
import { queuePwaBannerForNextLoad } from "@/hooks/use-pwa-trigger";
import { useRedirectIfLoggedIn } from "@/hooks/use-redirect-if-logged-in";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { authRedirectUrl } from "@/lib/auth-redirect";
import { AUTH_ROUTES, PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthHeader } from "@/components/auth/auth-header";
import { AuthAlert } from "@/components/auth/auth-alert";
import { AuthNotice } from "@/components/auth/auth-notice";
import { AuthMethodButton, AuthOutlineButton } from "@/components/auth/auth-outline-button";
import { AuthPasswordInput } from "@/components/auth/auth-password-field";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { LegalLinks } from "@/components/auth/legal-links";
import { NightField, NightInput, NightLinkButton } from "@/components/pichangas/night-controls";
import { PitchButton } from "@/components/pichangas/night-ui";
import { authFetch } from "@/lib/auth-fetch";
import { trackEvent } from "@/lib/pixel";

const registerSchema = z.object({
  email: z.string().email("Ingresa un email válido"),
  password: z.string().min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function Register() {
  const [, setLocation] = useLocation();
  useRedirectIfLoggedIn();
  const [emailSent, setEmailSent] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  const [error, setError] = useState("");
  // Primero se elige el metodo (correo o Google); el formulario de correo es el segundo paso.
  const [method, setMethod] = useState<"options" | "email">("options");

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: "", password: "" },
  });
  const { register, formState: { errors, isSubmitting } } = form;

  const onSubmit = async (data: RegisterForm) => {
    setError("");
    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: data.email.trim(),
        password: data.password,
        options: { emailRedirectTo: authRedirectUrl(AUTH_ROUTES.callback) },
      });

      if (signUpError) {
        const msg = (signUpError.message || "").toLowerCase();
        if (signUpError.code === "user_already_exists" || msg.includes("already registered")) {
          setDuplicateEmail(true);
        } else {
          setError(
            signUpError.status === 429 || signUpError.code === "over_email_send_rate_limit"
              ? "Demasiados intentos. Intenta de nuevo en unos minutos."
              : signUpError.code === "weak_password"
                ? "La contraseña es demasiado débil. Prueba con otra más segura."
                : "No se pudo crear la cuenta. Intenta de nuevo.",
          );
        }
        return;
      }

      // Correo ya registrado: Supabase devuelve un usuario sin identidades (y sin error) para no filtrar cuentas.
      if (signUpData.user && (signUpData.user.identities?.length ?? 0) === 0) {
        setDuplicateEmail(true);
        return;
      }

      trackEvent("CompleteRegistration", { userType: "student" });

      if (!signUpData.session) {
        // Confirmacion de correo activa: sin sesion hasta que abra el enlace.
        setRegisteredEmail(data.email.trim());
        setEmailSent(true);
        return;
      }

      // Con sesion: el servidor crea la cuenta en la base la primera vez.
      queryClient.clear();
      const response = await authFetch(CURRENT_USER_PATH);
      if (response.ok) queryClient.setQueryData(CURRENT_USER_KEY, await response.json());
      toast({ title: "Registro exitoso", description: "Bienvenido a Pichanguito" });
      queuePwaBannerForNextLoad();
      // Client-side nav, not a hard reload: see CLAUDE.md (/login bounce).
      setLocation(PLAY_ROUTES.feed);
    } catch {
      setError("No se pudo conectar al servidor. Revisa tu conexión e inténtalo de nuevo.");
    }
  };

  // Verificacion de correo enviada: panel informativo.
  if (emailSent) {
    return (
      <AuthShell>
        <AuthNotice
          icon={MailCheck}
          title="Revisa tu email"
          pageTitle
          hint={<>
            <p className="font-bold">¿No recibiste el email?</p>
            <p>Revisa tu carpeta de spam. Puede tardar unos minutos.</p>
          </>}
          actions={<PitchButton className="w-full" onClick={() => setLocation(ROUTES.login)}>Ir a iniciar sesión</PitchButton>}
        >
          Te enviamos un enlace de confirmación a <span className="font-bold text-night-text">{registeredEmail}</span>.
          Haz clic en el enlace para confirmar tu cuenta y luego inicia sesión.
        </AuthNotice>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      {method === "options" ? (
        <>
          <AuthHeader title="Crea tu cuenta" />

          <div className="flex flex-col gap-3">
            <AuthMethodButton label="Registrarme con email" icon={<Mail className="size-icon-md" aria-hidden />} onClick={() => setMethod("email")} data-testid="button-method-email" />
            <GoogleAuthButton label="Registrarme con Google" />
          </div>

          <div className="mt-auto space-y-3 text-center">
            <p className="text-body text-night-muted">¿Ya tienes cuenta?</p>
            <AuthOutlineButton onClick={() => setLocation(ROUTES.login)} data-testid="link-login">
              Iniciar sesión
            </AuthOutlineButton>
          </div>
          <LegalLinks />
        </>
      ) : (
        <>
          <AuthHeader title="Registrarme con email" />

          <form onSubmit={form.handleSubmit(onSubmit)} onChange={() => error && setError("")} className="flex flex-col gap-6" noValidate>
            <div className="flex flex-col gap-field-gap">
              <NightField
                label="Email"
                required
                error={errors.email?.message || (duplicateEmail && "Este email ya está registrado. Inicia sesión.")}
              >
                {(control) => (
                  <NightInput
                    type="email"
                    placeholder="email@ejemplo.com"
                    autoComplete="email"
                    autoFocus
                    data-testid="input-email"
                    {...control}
                    {...register("email", { onChange: () => setDuplicateEmail(false) })}
                  />
                )}
              </NightField>

              <NightField label="Contraseña" required error={errors.password?.message}>
                {(control) => (
                  <AuthPasswordInput
                    placeholder={`Mínimo ${PASSWORD_MIN} caracteres`}
                    autoComplete="new-password"
                    data-testid="input-password"
                    toggleTestId="button-toggle-password"
                    {...control}
                    {...register("password")}
                  />
                )}
              </NightField>
            </div>

            {duplicateEmail && (
              <NightLinkButton className="self-start" onClick={() => setLocation(ROUTES.login)}>
                Ya tengo cuenta: iniciar sesión
              </NightLinkButton>
            )}

            {error && <AuthAlert>{error}</AuthAlert>}

            <PitchButton type="submit" isLoading={isSubmitting} className="w-full" data-testid="button-submit">
              {isSubmitting ? "Creando cuenta…" : "Crear cuenta"}
            </PitchButton>

            <NightLinkButton className="self-center" onClick={() => { setError(""); setMethod("options"); }}>
              <ArrowLeft className="size-icon-md" aria-hidden />
              Otras formas de registrarme
            </NightLinkButton>
          </form>

          <LegalLinks />
        </>
      )}
    </AuthShell>
  );
}

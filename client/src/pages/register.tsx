import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormMessage, OutlinedFormControl } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { queuePwaBannerForNextLoad } from "@/hooks/use-pwa-trigger";
import { useLocation } from "wouter";
import { useRedirectIfLoggedIn } from "@/hooks/use-redirect-if-logged-in";
import { Loader2, MailCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { authRedirectUrl } from "@/lib/auth-redirect";
import { AUTH_ROUTES, PLAY_ROUTES } from "@/lib/routes";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthHeader } from "@/components/auth/auth-header";
import { AuthNotice } from "@/components/auth/auth-notice";
import { AuthDivider, GoogleAuthButton } from "@/components/auth/google-auth-button";
import { LegalLinks } from "@/components/auth/legal-links";
import { authFetch } from "@/lib/auth-fetch";
import { trackEvent } from "@/lib/pixel";
import { PasswordInput } from "@/components/ui/password-input";

const registerSchema = z.object({
  email: z.string().email("Ingresa un email válido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function Register() {
  const [, setLocation] = useLocation();
  useRedirectIfLoggedIn();
  const [emailSent, setEmailSent] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [duplicateEmail, setDuplicateEmail] = useState(false);
  const { toast } = useToast();

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
    }
  });

  const onSubmit = async (data: RegisterForm) => {
    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: data.email.trim(),
        password: data.password,
        options: { emailRedirectTo: authRedirectUrl(AUTH_ROUTES.callback) }
      });

      if (signUpError) {
        const msg = (signUpError.message || '').toLowerCase();
        if (signUpError.code === 'user_already_exists' || msg.includes('already registered')) {
          setDuplicateEmail(true);
        } else {
          toast({
            title: "Error en el registro",
            description: signUpError.status === 429 || signUpError.code === 'over_email_send_rate_limit'
              ? "Demasiados intentos. Intenta de nuevo en unos minutos."
              : signUpError.code === 'weak_password'
                ? "La contraseña es demasiado débil. Prueba con otra más segura."
                : "No se pudo crear la cuenta. Intenta de nuevo.",
            variant: "destructive"
          });
        }
        return;
      }

      // Correo ya registrado: Supabase devuelve un usuario sin identidades (y sin error) para no filtrar cuentas.
      if (signUpData.user && (signUpData.user.identities?.length ?? 0) === 0) {
        setDuplicateEmail(true);
        return;
      }

      trackEvent('CompleteRegistration', { userType: 'student' });

      if (!signUpData.session) {
        // Confirmacion de correo activa: sin sesion hasta que abra el enlace.
        setRegisteredEmail(data.email.trim());
        setEmailSent(true);
        return;
      }

      // Con sesion: el servidor crea la cuenta en la base la primera vez.
      queryClient.clear();
      const response = await authFetch("/api/user/current");
      if (response.ok) queryClient.setQueryData(["/api/user/current"], await response.json());
      toast({ title: "Registro exitoso", description: "Bienvenido a Pelota Amarilla" });
      queuePwaBannerForNextLoad();
      // Client-side nav, not a hard reload: see CLAUDE.md (/login bounce).
      setLocation(PLAY_ROUTES.feed);
    } catch {
      toast({
        title: "Error de conexión",
        description: "No se pudo conectar al servidor",
        variant: "destructive"
      });
    }
  };

  // Email verification sent — show informational panel (soft block, phase 1)
  if (emailSent) {
    return (
      <AuthShell>
          <AuthNotice
            icon={MailCheck}
            title="Revisa tu correo"
            pageTitle
            hint={<>
              <p className="font-medium">¿No recibiste el correo?</p>
              <p>Revisa tu carpeta de spam. Puede tardar unos minutos.</p>
            </>}
            actions={
              <Button size="lg" onClick={() => setLocation('/login')} className="w-full">
                Ir a iniciar sesión
              </Button>
            }
          >
            Te enviamos un enlace de confirmación a{' '}
            <span className="font-medium text-gray-900">{registeredEmail}</span>.
            Haz clic en el enlace para confirmar tu cuenta y luego inicia sesión.
          </AuthNotice>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
          <AuthHeader
            title="Crear cuenta"
            subtitle="Crea tu cuenta para anotarte a pichangas."
          />

          <GoogleAuthButton />

          <AuthDivider />

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
              {/* Sin etiqueta visible (placeholder); el label sr-only conserva el nombre accesible. */}
              <div className="flex flex-col gap-field-gap">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <OutlinedFormControl label="Correo electrónico">
                        <FormControl>
                          <Input
                            type="email"
                            placeholder="correo@ejemplo.com"
                            autoComplete="email"
                            {...field}
                            onChange={(e) => { field.onChange(e); setDuplicateEmail(false); }}
                            data-testid="input-email"
                          />
                        </FormControl>
                      </OutlinedFormControl>
                      <FormMessage />
                      {duplicateEmail && (
                        <p className="mt-1 text-caption text-error-fg">
                          Este correo ya está registrado.{" "}
                          <button type="button" onClick={() => setLocation("/login")} className="font-medium underline hover:opacity-80">
                            Inicia sesión
                          </button>
                        </p>
                      )}
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <OutlinedFormControl label="Contraseña">
                        <FormControl>
                          <PasswordInput
                            placeholder="Mínimo 6 caracteres"
                            autoComplete="new-password"
                            {...field}
                            data-testid="input-password"
                            toggleTestId="button-toggle-password"
                          />
                        </FormControl>
                      </OutlinedFormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={form.formState.isSubmitting}
                data-testid="button-submit"
              >
                {form.formState.isSubmitting ? (
                  <><Loader2 className="size-icon-lg animate-spin mr-2" />Creando cuenta…</>
                ) : 'Crear cuenta'}
              </Button>
            </form>
          </Form>

          <div className="mt-auto space-y-3 pt-2 text-center">
            <p className="text-body text-gray-700">¿Ya tienes cuenta?</p>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => setLocation("/login")}
              data-testid="link-login"
            >
              Inicia sesión
            </Button>
          </div>
          <LegalLinks />
    </AuthShell>
  );
}

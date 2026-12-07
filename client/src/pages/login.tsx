import { Field } from "@/components/ui/field";
import { STALE_DEFAULT_MS } from "@/lib/timings";
import { CURRENT_USER_KEY, CURRENT_USER_PATH } from "@/lib/query-keys";
import { emailSchema, loginPasswordSchema } from "@/lib/auth-schemas";
import { MOCK_HOST_EMAILS } from "@shared/mock-hosts";
import { useState } from 'react';
import { useLocation } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { queryClient } from '@/lib/queryClient';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthHeader } from '@/components/auth/auth-header';
import { AuthAlert } from '@/components/auth/auth-alert';
import { AuthMethodOptions } from '@/components/auth/auth-method-options';
import { AuthEmailField } from '@/components/auth/auth-email-field';
import { AuthBackLink } from '@/components/auth/auth-back-link';
import { AuthPasswordInput } from '@/components/auth/auth-password-field';
import { DevQuickLogin } from '@/components/auth/dev-quick-login';
import { LegalLinks } from '@/components/auth/legal-links';
import { NightLinkButton } from '@/components/pichangas/night-controls';
import { ADMIN_ROUTES, AUTH_ROUTES, ROUTES } from "@/lib/routes";
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/auth-fetch';
import { consumePostLogin } from '@/lib/post-login';
import { useRedirectIfLoggedIn } from '@/hooks/use-redirect-if-logged-in';
import { Button } from "@/components/ui/button";

function authErrorMessage(err: { code?: string; message?: string; status?: number }): string {
  const msg = (err.message || '').toLowerCase();
  if (err.code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Confirma tu email para entrar. Revisa tu bandeja.';
  }
  if (err.code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'El correo o la contraseña no coinciden.';
  }
  if (err.status === 429 || err.code === 'over_request_rate_limit') {
    return 'Demasiados intentos. Intenta de nuevo en unos minutos.';
  }
  if (msg.includes('fetch') || msg.includes('network')) return 'Error de conexión. Intenta de nuevo.';
  return 'No se pudo iniciar sesión. Intenta de nuevo.';
}

const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [, setLocation] = useLocation();
  useRedirectIfLoggedIn();
  const [error, setError] = useState('');
  // Primero se elige el metodo (correo o Google); el formulario de correo es el segundo paso. Con ?email= se abre directo.
  const [method, setMethod] = useState<'options' | 'email'>(new URLSearchParams(window.location.search).get('email') ? 'email' : 'options');

  interface User {
    id: string;
    email: string;
    name: string;
    userType: string;
  }

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ['/api/users'],
    staleTime: STALE_DEFAULT_MS,
    enabled: import.meta.env.DEV
  });

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: new URLSearchParams(window.location.search).get('email') ?? '', password: '' }
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginForm) => {
      const signIn = () => supabase.auth.signInWithPassword({ email: credentials.email.trim(), password: credentials.password });
      let { error: authError } = await signIn();
      // Cuenta anterior a Supabase: su contrasena es un hash local que Supabase no conoce. El servidor la comprueba, la pasa a
      // Supabase y se reintenta (migracion al vuelo; ver /api/auth/legacy-migrate). Si no aplica, se muestra el error original.
      if (authError && (authError.code === 'invalid_credentials' || (authError.message || '').toLowerCase().includes('invalid login credentials'))) {
        const migrated = await fetch('/api/auth/legacy-migrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: credentials.email.trim(), password: credentials.password }),
        }).catch(() => null);
        if (migrated?.ok) ({ error: authError } = await signIn());
        else if (migrated && migrated.status !== 401) {
          const data = await migrated.json().catch(() => ({}));
          if ((data as { message?: string }).message) throw new Error((data as { message: string }).message);
        }
      }
      if (authError) throw new Error(authErrorMessage(authError));
      // El servidor crea/enlaza la cuenta la primera vez y devuelve el tipo de usuario.
      const response = await authFetch(CURRENT_USER_PATH);
      if (!response.ok) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        throw new Error('No pudimos cargar tu cuenta. Intenta de nuevo.');
      }
      return (await response.json()) as { userType?: string };
    },
    onSuccess: (user) => {
      // Client-side nav, not a hard reload: a reload would let
      // PersistQueryClientProvider restore the pre-login "not logged in"
      // snapshot from IndexedDB (throttled persist write can lose the
      // clear() below to the race), which home.tsx/admin-dashboard.tsx
      // read as a real logout and bounce straight back to /login.
      queryClient.clear();
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      if (user?.userType === 'admin') {
        setLocation(ADMIN_ROUTES.overview);
      } else {
        setLocation(consumePostLogin());
      }
    },
    onError: (error: Error) => {
      setError(error.message);
    }
  });

  const onSubmit = (data: LoginForm) => {
    setError('');
    loginMutation.mutate(data);
  };

  const handleTestLogin = async (testEmail: string) => {
    setError('');
    try {
      const response = await fetch('/api/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: testEmail })
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Error de autenticación');
      }
      const data = await response.json();
      queryClient.clear();
      queryClient.setQueryData(CURRENT_USER_KEY, data.user);
      setLocation(consumePostLogin());
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Error de autenticación');
    }
  };

  // Cuentas de prueba ancladas primero en cada grupo (orden = prioridad).
  const PINNED = [/^admin\b/i];
  const pinRank = (u: User) => {
    const i = PINNED.findIndex((re) => re.test(u.name || ''));
    return i === -1 ? PINNED.length : i;
  };
  const byPin = (list: User[]) => [...list].sort((a, b) => pinRank(a) - pinRank(b));

  // Jugadores falsos del seed de desarrollo (server/mock-pichangas.ts): entrada rapida sin contrasena.
  const mockUsers = users.filter((u: User) => u.email.endsWith('@pichangas.test'));
  // Los anfitriones (organizan partidos y pueden crear los suyos) van en su propio grupo.
  const hosts = mockUsers.filter((u: User) => (MOCK_HOST_EMAILS as readonly string[]).includes(u.email));
  const players = mockUsers.filter((u: User) => !hosts.includes(u));
  const admin = byPin(users.filter((u: User) => u.userType === 'admin'));


  const { register, formState: { errors } } = form;

  return (
    <AuthShell>
      {method === 'options' ? (
        <AuthMethodOptions
          title="Ingresa a tu cuenta"
          emailLabel="Ingresar con email"
          onEmail={() => setMethod('email')}
          googleLabel="Ingresar con Google"
          question="¿No tienes cuenta?"
          switchLabel="Crear cuenta"
          switchTestId="link-register"
          onSwitch={() => setLocation(ROUTES.register)}
        >
          {/* Acceso rapido: solo en desarrollo. */}
          {import.meta.env.DEV && (
            <DevQuickLogin
              groups={[
                { title: 'Anfitriones de prueba (organizan partidos)', users: hosts },
                { title: 'Jugadores de prueba', users: players },
                { title: 'Administración', users: admin },
              ]}
              onLogin={handleTestLogin}
              disabled={loginMutation.isPending}
            />
          )}
          {error && <AuthAlert>{error}</AuthAlert>}
        </AuthMethodOptions>
      ) : (
        <>
          <AuthHeader title="Ingresar con email" />

          <form onSubmit={form.handleSubmit(onSubmit)} onChange={() => error && setError('')} className="flex flex-col gap-6" noValidate>
            <div className="flex flex-col gap-field-gap">
              <AuthEmailField error={errors.email?.message} {...register('email')} />

              <Field label="Contraseña" required error={errors.password?.message}>
                {(control) => (
                  <AuthPasswordInput autoComplete="current-password" data-testid="input-password" toggleTestId="button-toggle-password" {...control} {...register('password')} />
                )}
              </Field>
            </div>

            {/* El correo viaja en el estado del historial, no en la URL: no queda en analitica ni en registros. */}
            <NightLinkButton className="self-end" onClick={() => setLocation(AUTH_ROUTES.forgotPassword, { state: { email: form.getValues('email').trim() } })}>
              ¿Olvidaste tu contraseña?
            </NightLinkButton>

            {error && <AuthAlert>{error}</AuthAlert>}

            <Button type="submit" isLoading={loginMutation.isPending} className="w-full" data-testid="button-submit">
              {loginMutation.isPending ? 'Iniciando sesión…' : 'Iniciar sesión'}
            </Button>

            <AuthBackLink label="Otras formas de ingresar" onClick={() => { setError(''); setMethod('options'); }} />
          </form>

          <LegalLinks />
        </>
      )}
    </AuthShell>
  );
}

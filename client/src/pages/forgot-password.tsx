import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MailCheck } from 'lucide-react';
import { useLocation } from 'wouter';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthHeader } from '@/components/auth/auth-header';
import { AuthAlert } from '@/components/auth/auth-alert';
import { AuthNotice } from '@/components/auth/auth-notice';
import { AuthEmailField } from '@/components/auth/auth-email-field';
import { AuthBackLink } from '@/components/auth/auth-back-link';
import { emailSchema } from '@/lib/auth-schemas';
import { PitchButton } from '@/components/pichangas/night-ui';
import { supabase } from '@/lib/supabase';
import { authRedirectUrl } from '@/lib/auth-redirect';
import { AUTH_ROUTES, ROUTES } from '@/lib/routes';

const forgotSchema = z.object({ email: emailSchema });
type ForgotForm = z.infer<typeof forgotSchema>;

export default function ForgotPassword() {
  const [, setLocation] = useLocation();
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');

  const form = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
    // Llega relleno con lo escrito en el login (estado del historial).
    defaultValues: { email: String(window.history.state?.email ?? '') },
  });
  const { register, watch, formState: { errors, isSubmitting } } = form;

  const onSubmit = async ({ email }: ForgotForm) => {
    setError('');
    try {
      // Supabase responde igual exista o no el correo (no filtra cuentas): el mensaje de exito es generico.
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: authRedirectUrl(AUTH_ROUTES.resetPassword),
      });
      if (resetError && (resetError.status === 429 || resetError.code === 'over_email_send_rate_limit')) {
        throw new Error('Demasiados intentos. Intenta de nuevo en unos minutos.');
      }
      if (resetError && resetError.status !== 400 && resetError.status !== 422) {
        throw new Error('No se pudo enviar el email. Intenta de nuevo.');
      }
      setSentTo(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el email. Intenta de nuevo.');
    }
  };

  const backToLogin = (
    <AuthBackLink label="Volver al inicio de sesión" onClick={() => setLocation(ROUTES.login)} />
  );

  return (
    <AuthShell>
      {!sentTo && <AuthHeader title="Restablecer contraseña" subtitle="Te enviaremos un enlace para elegir tu contraseña" />}

      {sentTo ? (
        <AuthNotice pageTitle icon={MailCheck} title="Revisa tu email" actions={backToLogin}>
          Si <span className="font-bold text-night-text">{sentTo}</span> está registrado, recibirás un enlace. Mira también en spam.
        </AuthNotice>
      ) : (
        <form onSubmit={form.handleSubmit(onSubmit)} onChange={() => error && setError('')} className="flex flex-col gap-6" noValidate>
          <AuthEmailField error={errors.email?.message} {...register('email')} />

          {error && <AuthAlert>{error}</AuthAlert>}

          <PitchButton type="submit" isLoading={isSubmitting} disabled={!watch('email').trim()} className="w-full" data-testid="button-submit">
            {isSubmitting ? 'Enviando…' : 'Enviar enlace'}
          </PitchButton>

          {backToLogin}
        </form>
      )}
    </AuthShell>
  );
}

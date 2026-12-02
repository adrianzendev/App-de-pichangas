import { useState } from 'react';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useLocation } from 'wouter';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthHeader } from '@/components/auth/auth-header';
import { AuthAlert } from '@/components/auth/auth-alert';
import { AuthNotice } from '@/components/auth/auth-notice';
import { NightField, NightInput, NightLinkButton } from '@/components/pichangas/night-controls';
import { PitchButton } from '@/components/pichangas/night-ui';
import { supabase } from '@/lib/supabase';
import { authRedirectUrl } from '@/lib/auth-redirect';
import { AUTH_ROUTES, ROUTES } from '@/lib/routes';

export default function ForgotPassword() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    try {
      // Supabase responde igual exista o no el correo (no filtra cuentas): el mensaje de exito es generico.
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authRedirectUrl(AUTH_ROUTES.resetPassword),
      });
      if (resetError && (resetError.status === 429 || resetError.code === 'over_email_send_rate_limit')) {
        throw new Error('Demasiados intentos. Intenta de nuevo en unos minutos.');
      }
      if (resetError && resetError.status !== 400 && resetError.status !== 422) {
        throw new Error('No se pudo enviar el correo. Intenta de nuevo.');
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el correo. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const backToLogin = (
    <NightLinkButton className="self-center" onClick={() => setLocation(ROUTES.login)}>
      <ArrowLeft className="size-icon-md" aria-hidden />
      Volver al inicio de sesión
    </NightLinkButton>
  );

  return (
    <AuthShell>
      <AuthHeader title="Restablecer contraseña" subtitle="Te enviaremos un enlace para elegir tu contraseña" />

      {sent ? (
        <AuthNotice
          icon={MailCheck}
          title="Revisa tu correo"
          hint={<>
            <p className="font-bold">¿No lo encuentras?</p>
            <p>Revisa tu carpeta de spam. Puede tardar unos minutos.</p>
          </>}
          actions={backToLogin}
        >
          Si <span className="font-bold text-night-text">{email}</span> está registrado, te enviamos un enlace para
          elegir tu contraseña.
        </AuthNotice>
      ) : (
        <form onSubmit={handleSubmit} onChange={() => error && setError('')} className="flex flex-col gap-6" noValidate>
          <NightField label="Correo electrónico" required>
            {(control) => (
              <NightInput
                type="email"
                placeholder="correo@ejemplo.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
                data-testid="input-email"
                {...control}
              />
            )}
          </NightField>

          {error && <AuthAlert>{error}</AuthAlert>}

          <PitchButton type="submit" isLoading={loading} disabled={!email.trim()} className="w-full" data-testid="button-submit">
            {loading ? 'Enviando…' : 'Enviar enlace'}
          </PitchButton>

          {backToLogin}
        </form>
      )}
    </AuthShell>
  );
}

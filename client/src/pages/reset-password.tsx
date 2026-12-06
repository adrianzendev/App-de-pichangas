import { AUTH_SUCCESS_REDIRECT_MS } from "@/lib/timings";
import { PASSWORD_MIN } from "@shared/limits";
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Check } from 'lucide-react';
import { useLocation } from 'wouter';
import { supabase } from '@/lib/supabase';
import { clearRecovery } from '@/lib/recovery-flag';
import { ROUTES } from '@/lib/routes';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthHeader } from '@/components/auth/auth-header';
import { AuthAlert } from '@/components/auth/auth-alert';
import { AuthNotice } from '@/components/auth/auth-notice';
import { AuthPasswordInput } from '@/components/auth/auth-password-field';
import { NightField, NightLinkButton } from '@/components/pichangas/night-controls';
import { PitchButton } from '@/components/pichangas/night-ui';
import { Spinner } from '@/components/ui/spinner';

const resetSchema = z.object({
  password: z.string().min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`),
  confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Las contraseñas no coinciden',
  path: ['confirmPassword'],
});

type ResetForm = z.infer<typeof resetSchema>;

function resetErrorMessage(err: { code?: string; message?: string }): string {
  const msg = (err.message || '').toLowerCase();
  if (err.code === 'same_password' || msg.includes('different from the old')) return 'La nueva contraseña debe ser distinta a la anterior.';
  if (err.code === 'weak_password') return 'La contraseña es demasiado débil. Prueba con otra más segura.';
  if (err.code === 'session_not_found' || msg.includes('session')) return 'El enlace de recuperación venció. Solicita uno nuevo.';
  return 'No se pudo actualizar la contraseña. Intenta de nuevo.';
}

export default function ResetPassword() {
  const [, setLocation] = useLocation();
  const [isReady, setIsReady] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const form = useForm<ResetForm>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const { register, formState: { errors, isSubmitting } } = form;

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    async function init() {
      // Case A: session already present (Supabase auto-exchanged PKCE code in auth-callback)
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email) {
        setUserEmail(session.user.email);
        setIsReady(true);
        return;
      }

      // Case B: listen for PASSWORD_RECOVERY / SIGNED_IN events
      // (fires when Supabase completes the PKCE exchange, or for legacy hash-based tokens)
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
        if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && s?.user?.email) {
          setUserEmail(s.user.email);
          setIsReady(true);
        }
      });
      unsubscribe = () => subscription.unsubscribe();
    }

    init();

    return () => { unsubscribe?.(); };
  }, []);

  const onSubmit = async (data: ResetForm) => {
    setError('');
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: data.password });
      if (updateError) throw new Error(resetErrorMessage(updateError));

      clearRecovery();
      // Cierra la sesion de recuperacion: la persona entra con su nueva contraseña.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      setDone(true);
      setTimeout(() => setLocation(ROUTES.login), AUTH_SUCCESS_REDIRECT_MS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.');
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
      <AuthHeader title="Nueva contraseña" subtitle="Elige una contraseña segura para tu cuenta" />

      {done ? (
        <AuthNotice icon={Check} title="¡Contraseña actualizada!">Ya puedes iniciar sesión con tu nueva contraseña. Redirigiendo…</AuthNotice>
      ) : !isReady ? (
        <div className="flex flex-col items-center gap-6 text-center">
          <Spinner size="lg" />
          <div className="flex flex-col gap-1">
            <p className="text-body text-night-muted">Verificando enlace de recuperación…</p>
            <p className="text-caption text-night-muted">Si este mensaje persiste, el enlace puede haber expirado.</p>
          </div>
          {backToLogin}
        </div>
      ) : (
        <form onSubmit={form.handleSubmit(onSubmit)} onChange={() => error && setError('')} className="flex flex-col gap-6" noValidate>
          {userEmail && (
            <p className="text-caption text-night-muted">
              Cambiando contraseña para <span className="font-bold text-night-text">{userEmail}</span>
            </p>
          )}

          <div className="flex flex-col gap-field-gap">
            <NightField label="Nueva contraseña" required error={errors.password?.message}>
              {(control) => <AuthPasswordInput autoComplete="new-password" data-testid="input-password" toggleTestId="button-toggle-password" {...control} {...register('password')} />}
            </NightField>

            <NightField label="Confirmar contraseña" required error={errors.confirmPassword?.message}>
              {(control) => <AuthPasswordInput autoComplete="new-password" data-testid="input-confirm-password" {...control} {...register('confirmPassword')} />}
            </NightField>
          </div>

          {error && <AuthAlert>{error}</AuthAlert>}

          <PitchButton type="submit" isLoading={isSubmitting} className="w-full" data-testid="button-submit">
            {isSubmitting ? 'Guardando…' : 'Guardar nueva contraseña'}
          </PitchButton>
        </form>
      )}
    </AuthShell>
  );
}

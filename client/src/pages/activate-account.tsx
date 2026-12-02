import { useLocation } from 'wouter';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthHeader } from '@/components/auth/auth-header';
import { AuthNotice } from '@/components/auth/auth-notice';
import { AuthOutlineButton } from '@/components/auth/auth-outline-button';
import { PitchButton } from '@/components/pichangas/night-ui';
import { AUTH_ROUTES, ROUTES } from '@/lib/routes';

// /activate-account?token=...: el enlace de activacion propio (token del servidor) ya no existe. Las contrasenas se
// definen con el enlace de recuperacion de Supabase; esta pantalla solo orienta a quien abra un correo antiguo.
export default function ActivateAccount() {
  const [, setLocation] = useLocation();

  return (
    <AuthShell>
      <AuthHeader title="Este enlace ya no es válido" subtitle="Ahora la contraseña se define con un enlace nuevo" />

      <AuthNotice
        title="Define tu contraseña desde aquí"
        actions={
          <>
            <PitchButton className="w-full" onClick={() => setLocation(AUTH_ROUTES.forgotPassword)} data-testid="button-go-forgot">
              Definir mi contraseña
            </PitchButton>
            <AuthOutlineButton onClick={() => setLocation(ROUTES.login)} data-testid="button-go-login">
              Ir a iniciar sesión
            </AuthOutlineButton>
          </>
        }
      >
        Los enlaces de activación anteriores dejaron de funcionar. Escribe tu correo y te enviaremos un enlace nuevo para elegir tu contraseña.
      </AuthNotice>
    </AuthShell>
  );
}

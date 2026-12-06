import { AUTH_ERROR_REDIRECT_MS, AUTH_SESSION_WAIT_MS, AUTH_SUCCESS_REDIRECT_MS } from "@/lib/timings";
import { CURRENT_USER_KEY, CURRENT_USER_PATH } from "@/lib/query-keys";
import { useEffect, useState } from 'react';
import { ADMIN_ROUTES, AUTH_ROUTES, PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { completeAuthFromUrl } from '@/lib/auth-session';
import { useLocation, useSearch } from 'wouter';
import { MailCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { authFetch } from '@/lib/auth-fetch';
import { consumePostLogin } from '@/lib/post-login';
import { isRecoveryPending } from '@/lib/recovery-flag';
import { queryClient } from '@/lib/queryClient';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthNotice } from '@/components/auth/auth-notice';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/hooks/use-toast';

type ServerLogin = { ok: boolean; userType?: string; message?: string; user?: unknown };

// La sesion de Supabase ya esta establecida: el servidor crea o enlaza la cuenta en la base al pedir el usuario actual.
async function loadCurrentUser(): Promise<ServerLogin> {
  try {
    const response = await authFetch(CURRENT_USER_PATH);
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return { ok: false, message: (data as any).message || 'Error al iniciar sesión.' };
    }
    const user = await response.json().catch(() => null);
    return { ok: !!user, userType: user?.userType, user: user ?? undefined, message: user ? undefined : 'Error al iniciar sesión.' };
  } catch {
    return { ok: false, message: 'Error de conexión con el servidor.' };
  }
}

function destinationFor(userType?: string) {
  // Solo el administrador entra al panel (admin-play.tsx devuelve a /play a cualquier otro tipo).
  if (userType === 'admin') return ADMIN_ROUTES.overview;
  return consumePostLogin();
}

export default function AuthCallback() {
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);
  const [, setLocation] = useLocation();
  const search = useSearch(); // un segundo deep link con la pantalla ya abierta cambia la query: se vuelve a procesar
  const { toast } = useToast();

  // Entrada a la app sin recarga completa: una recarga tras `queryClient.clear()` rehidrata un snapshot viejo de
  // IndexedDB y rebota a /login (ver CLAUDE.md, mismo bug que login.tsx).
  const enterApp = (result: ServerLogin) => {
    queryClient.clear();
    if (result.user) queryClient.setQueryData(CURRENT_USER_KEY, result.user);
    setLocation(destinationFor(result.userType));
  };

  useEffect(() => {
    let active = true;
    let timeoutId: ReturnType<typeof setTimeout>;
    let unsubscribe: (() => void) | null = null;

    // Resultado del login con Google.
    function finishOAuth(result: ServerLogin, onError: () => void) {
      if (!active) return;
      if (!result.ok) {
        setError(result.message || 'Error al iniciar sesión.');
        onError();
        return;
      }
      enterApp(result);
    }

    async function handleCallback() {
      try {
        // Intercambia el ?code PKCE si hace falta (deep link nativo) y lee la sesion; ver lib/auth-session.ts.
        const auth = await completeAuthFromUrl();
        if (!active) return;

        // Handle OAuth provider errors (e.g. user cancelled)
        if (auth.error) {
          setError('Autenticación cancelada o denegada.');
          timeoutId = setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS);
          return;
        }

        const type = auth.type;

        // Codigo vencido, ya usado o iniciado en otro navegador: no hay nada que esperar.
        if (auth.exchangeFailed) {
          setError(type === 'recovery' || isRecoveryPending()
            ? 'El enlace de recuperación no es válido o ha expirado.'
            : 'No se pudo completar la autenticación. Intenta de nuevo.');
          timeoutId = setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS);
          return;
        }

        // ── Email verification (signup confirmation link) ──────────────────
        if (type === 'signup') {
          await new Promise(r => setTimeout(r, 600));
          if (!active) return;
          const result = auth.session?.access_token ? await loadCurrentUser() : null;
          if (!active) return;
          if (!result?.ok) {
            setError('Email verificado, pero no pudimos iniciar tu sesión. Si abriste el enlace en otro navegador, inicia sesión aquí.');
            timeoutId = setTimeout(() => setLocation(ROUTES.login), 4000);
            return;
          }
          setVerified(true);
          timeoutId = setTimeout(() => enterApp(result), AUTH_SUCCESS_REDIRECT_MS);
          return;
        }

        // ── Password recovery ──────────────────────────────────────────────
        // Supabase v2 PKCE: the recovery link arrives as ?code=...&type=recovery
        // detectSessionInUrl:true auto-exchanges the code and fires PASSWORD_RECOVERY.
        // We wait for either an existing session or the auto-exchange event,
        // then redirect to /reset-password (no hash needed — session is in localStorage).
        if (type === 'recovery' || isRecoveryPending()) {
          // Case A: session already exchanged before this effect ran
          if (auth.session) {
            setLocation(AUTH_ROUTES.resetPassword);
            return;
          }

          // Case B: wait for auto-exchange via onAuthStateChange
          const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
              clearTimeout(timeoutId);
              unsubscribe?.();
              setLocation(AUTH_ROUTES.resetPassword);
            }
          });
          unsubscribe = () => subscription.unsubscribe();

          timeoutId = setTimeout(() => {
            unsubscribe?.();
            setError('El enlace de recuperación no es válido o ha expirado.');
            setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS);
          }, AUTH_SESSION_WAIT_MS);
          return;
        }

        // ── OAuth (Google) ─────────────────────────────────────────────────
        if (auth.session?.access_token) {
          const result = await loadCurrentUser();
          finishOAuth(result, () => { timeoutId = setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS); });
          return;
        }

        // Case B: Wait for Supabase to finish exchanging (async auto-exchange)
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_IN' && session?.access_token) {
            clearTimeout(timeoutId);
            unsubscribe?.();
            void loadCurrentUser().then((result) => finishOAuth(result, () => {
              timeoutId = setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS);
            }));
          }
        });
        unsubscribe = () => subscription.unsubscribe();

        // Timeout: if nothing happens within AUTH_SESSION_WAIT_MS, give up
        timeoutId = setTimeout(() => {
          unsubscribe?.();
          setError('No se pudo completar la autenticación. Intenta de nuevo.');
          setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS);
        }, AUTH_SESSION_WAIT_MS);

      } catch (err) {
        if (!active) return;
        console.error('[auth-callback] Unexpected error:', err);
        setError('Error inesperado. Redirigiendo…');
        timeoutId = setTimeout(() => setLocation(ROUTES.login), AUTH_ERROR_REDIRECT_MS);
      }
    }

    handleCallback();

    return () => {
      active = false;
      clearTimeout(timeoutId);
      unsubscribe?.();
    };
  }, [search]);

  return (
    <AuthShell>
      <div role="status">
        {error ? (
          <AuthNotice pageTitle title="No pudimos continuar" hint={<p>Redirigiendo al login…</p>}>{error}</AuthNotice>
        ) : verified ? (
          <AuthNotice pageTitle icon={MailCheck} title="¡Email verificado!">Tu cuenta está confirmada. Redirigiendo…</AuthNotice>
        ) : (
          <div className="flex flex-col items-center gap-6 text-center">
            <Spinner size="lg" />
            <h1 className="text-heading font-bold text-night-text">Completando autenticación…</h1>
          </div>
        )}
      </div>
    </AuthShell>
  );
}

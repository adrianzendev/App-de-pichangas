import { CACHE_RETENTION_MS } from "@/lib/timings";
import { CURRENT_USER_KEY, CURRENT_USER_PATH } from "@/lib/query-keys";
import { Switch, Route, Router as WouterRouter, useLocation, useParams } from "wouter";
import { aroundNav } from "@/lib/page-transition";
import { AUTH_ROUTES, LEGACY_ROUTES, PLAY_PATTERNS, PLAY_ROUTES, ROUTES, ADMIN_PATTERNS, ADMIN_ROUTES } from "@/lib/routes";
import { queryClient, persister } from "./lib/queryClient";
import { useQuery, defaultShouldDehydrateQuery } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { PageLoader } from "@/components/ui/spinner";
import PwaInstallBanner from "@/components/ui/pwa-install-banner";
import { OfflineBanner } from "@/components/ui/offline-banner";
import { ImpersonationBanner } from "@/components/ui/impersonation-banner";
import { trackEvent, getConsent, onConsentChange } from "@/lib/pixel";
import { ConsentBanner } from "@/components/ui/consent-banner";
import { MotionConfig } from "framer-motion";
import type { UserWithType } from "@shared/schema";
import { syncClarity } from "@/lib/clarity";
import { GridOverlay } from "@/components/dev/grid-overlay";


// Cada pagina en su propio chunk: una ruta solo descarga lo suyo (admin-dashboard pesa >1 MB).
const Landing = lazy(() => import("@/pages/landing"));
const Play = lazy(() => import("@/pages/play"));
const AdminPlay = lazy(() => import("@/pages/admin-play"));
const NotFound = lazy(() => import("@/pages/not-found"));
const Login = lazy(() => import("@/pages/login"));
const Register = lazy(() => import("@/pages/register"));
const AuthCallback = lazy(() => import("@/pages/auth-callback"));
const ResetPassword = lazy(() => import("@/pages/reset-password"));
const ForgotPassword = lazy(() => import("@/pages/forgot-password"));
const ActivateAccount = lazy(() => import("@/pages/activate-account"));
const PrivacyPage = lazy(() => import("@/pages/legal").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("@/pages/legal").then((m) => ({ default: m.TermsPage })));
const DeleteAccountPage = lazy(() => import("@/pages/delete-account"));

// Formatos anteriores de la URL de un partido (enlaces de invitacion ya compartidos): redirigen a la ruta actual
// conservando :id, la query y el hash. Navegacion del lado del cliente (sin hard reload).
function LegacyRedirect({ to }: { to: string }) {
  const [, setLocation] = useLocation();
  const params = useParams<Record<string, string>>();
  useEffect(() => {
    const path = to.replace(/:([A-Za-z]+)/g, (_, key: string) => params[key] ?? "");
    setLocation(path + window.location.search + window.location.hash, { replace: true });
  }, []);
  return null;
}

function Router() {
  return (
    <Switch>
      <Route path={ROUTES.root} component={Landing} />
      <Route path={PLAY_ROUTES.feed} component={Play} />
      <Route path={PLAY_ROUTES.mine} component={Play} />
      <Route path={PLAY_ROUTES.chats} component={Play} />
      <Route path={PLAY_PATTERNS.chat} component={Play} />
      <Route path={PLAY_ROUTES.profile} component={Play} />
      <Route path={PLAY_ROUTES.host} component={Play} />
      <Route path={PLAY_ROUTES.hostNew} component={Play} />
        <Route path={PLAY_PATTERNS.pass} component={Play} />
        <Route path={PLAY_PATTERNS.pay} component={Play} />
        <Route path={PLAY_PATTERNS.match} component={Play} />
      <Route path={ADMIN_ROUTES.overview} component={AdminPlay} />
      <Route path={ADMIN_PATTERNS.section} component={AdminPlay} />
      <Route path={ADMIN_PATTERNS.item} component={AdminPlay} />
      <Route path={ROUTES.login} component={Login} />
      <Route path={ROUTES.register} component={Register} />
      <Route path={AUTH_ROUTES.callback} component={AuthCallback} />
      <Route path={AUTH_ROUTES.resetPassword} component={ResetPassword} />
      <Route path={AUTH_ROUTES.forgotPassword} component={ForgotPassword} />
      <Route path={ROUTES.activateAccount} component={ActivateAccount} />
      <Route path={ROUTES.privacy} component={PrivacyPage} />
      <Route path={ROUTES.terms} component={TermsPage} />
      <Route path={ROUTES.deleteAccount} component={DeleteAccountPage} />
      {Object.entries(LEGACY_ROUTES).map(([from, to]) => (
        <Route key={from} path={from}>
          <LegacyRedirect to={to} />
        </Route>
      ))}

      <Route component={NotFound} />
    </Switch>
  );
}

// Clarity espera a saber quien es el usuario (el email decide si se graba).
function ClarityGate() {
  const [location] = useLocation();
  const { data: currentUser, isLoading } = useQuery<UserWithType | null>({
    queryKey: CURRENT_USER_KEY,
    enabled: location !== AUTH_ROUTES.callback,
  });
  const email = currentUser?.email;
  const userType = currentUser?.userType;
  const [consent, setConsentState] = useState(getConsent());
  useEffect(() => onConsentChange(setConsentState), []);
  useEffect(() => {
    // Clarity graba la sesion: solo con consentimiento.
    if (location !== AUTH_ROUTES.callback && !isLoading && consent === "granted") syncClarity(email, location, userType);
  }, [isLoading, email, userType, location, consent]);
  return null;
}

function PixelRouteTracker() {
  const [location] = useLocation();
  const { data: currentUser } = useQuery<UserWithType>({
    queryKey: CURRENT_USER_KEY,
    enabled: location !== AUTH_ROUTES.callback,
  });
  const isFirstRender = useRef(true);
  const userTypeRef = useRef(currentUser?.userType);
  userTypeRef.current = currentUser?.userType;

  useEffect(() => {
    // loadPixel() (tras aceptar) ya disparo el PageView inicial — este efecto solo cubre
    // cambios de ruta posteriores. Depende solo de `location`: si dependiera
    // de currentUser, cada refetch dispararia otro PageView sin cambio de ruta.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // El equipo interno (admin/agent) no cuenta en las metricas de visitas.
    if (userTypeRef.current === 'admin' || userTypeRef.current === 'agent') return;
    trackEvent('PageView');
  }, [location]);

  return null;
}

function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: CACHE_RETENTION_MS,
        // v3: descarta las copias guardadas con la sesion en null (ver shouldDehydrateQuery).
        buster: "v3",
        dehydrateOptions: {
          // Solo lo que el usuario necesita ver instantaneo entre sesiones
          // (la sesion). Vistas de admin y demas queries
          // volatiles/pesadas quedan fuera del disco — se refetchean
          // normal, no aportan a "instant load" y agrandan cada write.
          shouldDehydrateQuery: (query) => {
            if (!defaultShouldDehydrateQuery(query)) return false;
            const key = query.queryKey[0];
            // Nunca se guarda "sin sesion" (null): si luego se inicia sesion (otra pestana, Google, el panel) y se recarga, esa copia se
            // serviria como fresca y los paneles (/panel, /play) mandarian a /login aunque haya sesion. Un usuario real si se guarda.
            return key === CURRENT_USER_PATH && query.state.data != null;
          },
        },
      }}
    >
      <MotionConfig reducedMotion="user">
      <WouterRouter aroundNav={aroundNav}>
      <TooltipProvider>
        {/* Edge-to-edge (Android): tapa la barra de estado para que el contenido no se vea bajo hora/bateria. 0px en navegador. */}
        <div aria-hidden className="vt-safe-top status-bar-cover pointer-events-none fixed inset-x-0 top-0 z-toast h-safe-top" />
        <Toaster />
        {import.meta.env.DEV && <GridOverlay />}
        <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Router />
          </Suspense>
        </ErrorBoundary>
        <PixelRouteTracker />
        <ClarityGate />
        <ConsentBanner />
        
      </TooltipProvider>
      <PwaInstallBanner />
      <OfflineBanner />
      <ImpersonationBanner />
      </WouterRouter>
      </MotionConfig>
    </PersistQueryClientProvider>
  );
}

export default App;

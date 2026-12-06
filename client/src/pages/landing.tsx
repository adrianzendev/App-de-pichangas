import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight, ChevronDown, Download, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MatchCard, MatchCardSkeleton } from "@/components/pichangas/match-card";
import { CollapsibleCard } from "@/components/pichangas/detail-cards";
import { CitySelect, NightHeading, NightMenu } from "@/components/pichangas/night-ui";
import { LANDING_FAQ, LANDING_HERO_PHOTOS, LANDING_IMAGES, LANDING_NAV, LANDING_SOCIAL, LANDING_STEPS } from "@/lib/landing-content";
import { PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { usePwaInstall } from "@/hooks/use-pwa-trigger";
import { toast } from "@/hooks/use-toast";
import { PhotoDots } from "@/components/ui/photo-dots";
import { citiesOf, nearestCity, useMatches, useVenues } from "@/lib/pichangas";

// Pagina principal publica (/): presenta la app, muestra las proximas pichangas reales y lleva a /play. Sin sesion obligatoria.

const SHELL = "mx-auto w-full max-w-container px-page-h";

// Franja de ancho completo (fondo blanco o gris muy suave) con el contenido centrado: pagina normal, sin tarjetas flotantes.
function Band({ children, tone = "white" }: { children: ReactNode; tone?: "white" | "soft" }) {
  return (
    <div className={tone === "soft" ? "bg-gray-50" : "bg-white"}>
      <div className={`${SHELL} py-10 md:py-14`}>{children}</div>
    </div>
  );
}

function SectionTitle({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div id={id} className="flex scroll-mt-28 flex-wrap items-center justify-between gap-3">
      <NightHeading level={2}>{children}</NightHeading>
      {aside}
    </div>
  );
}

// "Instalar app": con prompt del navegador lo lanza; sin el (iOS, Safari, Firefox) explica los pasos.
function InstallButton() {
  const { show, install, isIos } = usePwaInstall();
  if (!show) return null;
  const onClick = async () => {
    if ((await install()) === "manual") {
      toast({
        title: "Instala Pichanguito",
        description: isIos ? "Toca Compartir y luego «Agregar a pantalla de inicio»" : "En el menú del navegador elige «Instalar app» o «Agregar a pantalla de inicio»",
      });
    }
  };
  return <Button variant="outline" size="sm" onClick={onClick} className="hidden border-white/70 bg-transparent text-white hover:bg-white/15 lg:inline-flex" data-testid="install-app"><Download aria-hidden />Instalar app</Button>;
}

function Header({ c }: { c: LandingCity }) {
  // Transparente sobre la foto del hero; al bajar de ella, barra de color solido (como Volo).
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > window.innerHeight * 0.7 - 96);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const linkClass = "whitespace-nowrap text-label font-semibold text-white underline-offset-4 hover:underline focus-visible:underline";

  return (
    // Barra normal de ancho completo: logo y enlaces a la izquierda, acciones a la derecha.
    <header className={`fixed inset-x-0 top-0 z-sticky transition-colors duration-200 ${solid ? "bg-night-text" : "bg-gradient-to-b from-black/50 to-transparent"}`}>
      <div className={SHELL}>
        <div className="flex h-16 items-center gap-6 md:h-20">
          <Link href={ROUTES.root} aria-label="Pichanguito, inicio" className="shrink-0"><img src={LANDING_IMAGES.logo} alt="Pichanguito" width={480} height={154} className="h-10 w-auto brightness-0 invert" /></Link>
          <CityChip c={c} />
          <nav aria-label="Secciones" className="hidden items-center gap-6 md:flex">
            {LANDING_NAV.map((item) => (
              <a key={item.href} href={item.href} className={linkClass}>{item.label}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <InstallButton />
            <Button asChild variant="outline" size="sm" className="border-white/70 bg-transparent text-white hover:bg-white/15"><Link href={ROUTES.login}>Ingresar</Link></Button>
            <Button asChild size="sm" className="hidden bg-white text-night-text hover:bg-gray-50 sm:inline-flex"><Link href={ROUTES.register}>Crear cuenta</Link></Button>
          </div>
        </div>
      </div>
    </header>
  );
}

const PILL = "inline-flex h-14 w-full max-w-sm items-center justify-between gap-3 rounded-full bg-white px-5 text-body font-semibold text-night-text hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2";

// Selector de ciudad del hero: abre la lista de ciudades con canchas; con una sola, lleva a sus pichangas.
const CHIP = "hidden h-9 items-center gap-2 rounded-full bg-white/15 px-3 text-label font-semibold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white lg:inline-flex";

// Version chica del selector para la cabecera, junto al logo (como el "Elegir ciudad" de Volo).
function CityChip({ c }: { c: LandingCity }) {
  const { city, setCity, cities } = c;
  if (!city) return null;
  const inner = <><MapPin className="size-icon-md shrink-0" aria-hidden />{city}<ChevronDown className="size-icon-md shrink-0" aria-hidden /></>;
  if (cities.length < 2) return <a href="#pichangas" className={CHIP}>{inner}</a>;
  return <NightMenu value={city} options={cities.map((x) => ({ id: x, label: x }))} onSelect={setCity} align="start" ariaLabel={`Ciudad: ${city}`} testId="header-city" className={CHIP} trigger={inner} />;
}

function CityPill({ c }: { c: LandingCity }) {
  const { city, setCity, cities } = c;
  const inner = (
    <>
      <span className="flex min-w-0 items-center gap-3"><MapPin className="size-icon-lg shrink-0" aria-hidden /><span className="truncate">{city || "Elige tu ciudad"}</span></span>
      <ChevronDown className="size-icon-md shrink-0 text-night-muted" aria-hidden />
    </>
  );
  if (cities.length < 2) return <a href="#pichangas" className={PILL} aria-label={`Ver pichangas en ${city || "tu ciudad"}`}>{inner}</a>;
  return <NightMenu value={city} options={cities.map((x) => ({ id: x, label: x }))} onSelect={setCity} align="start" ariaLabel={`Ciudad: ${city}`} testId="hero-city" className={PILL} trigger={inner} />;
}

function Hero({ c }: { c: LandingCity }) {
  const [activePhoto, setActivePhoto] = useState(0);
  const photo = LANDING_HERO_PHOTOS[activePhoto];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActivePhoto((current) => (current + 1) % LANDING_HERO_PHOTOS.length);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [activePhoto]);

  return (
    <section className="relative isolate grid w-full place-items-center overflow-hidden bg-scrim" aria-labelledby="landing-title">
      <img
        src={photo.src} alt={photo.alt} width={photo.width} height={photo.height}
        fetchPriority={activePhoto === 0 ? "high" : "auto"}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-scrim/60" aria-hidden />
      <div className={`${SHELL} relative flex flex-col items-center justify-center gap-6 pb-20 pt-32 text-center text-white md:pb-28 md:pt-36`} style={{ minHeight: "70dvh" }}>
        <h1 id="landing-title" className="max-w-2xl text-h1">Tu próxima pichanga empieza aquí</h1>
        <p className="max-w-md text-body">Encuentra un partido cerca de ti y reserva tu cupo.</p>
        <CityPill c={c} />
      </div>
      <PhotoDots
        count={LANDING_HERO_PHOTOS.length} active={activePhoto} onSelect={setActivePhoto} groupLabel="Fotos de la portada"
        itemLabel={(i) => `Foto ${i + 1}: ${LANDING_HERO_PHOTOS[i].alt}`}
      />
    </section>
  );
}

// Ciudad de la landing: la del jugador segun su ubicacion (el navegador pide permiso). Sin permiso o sin respuesta: Cusco si existe
// (la primera plaza de la app); si no, la primera con canchas. Si el jugador elige otra a mano, no se pisa.
function useLandingCity() {
  const { data: venues = [], isLoading: venuesLoading } = useVenues();
  const cities = useMemo(() => citiesOf(venues), [venues]);
  const [city, setCity] = useState("");
  const [geoDone, setGeoDone] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!("geolocation" in navigator)) { setGeoDone(true); return; }
    const timer = window.setTimeout(() => setGeoDone(true), 15000);
    navigator.geolocation.getCurrentPosition(
      (p) => { window.clearTimeout(timer); setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }); setGeoDone(true); },
      () => { window.clearTimeout(timer); setGeoDone(true); },
      { maximumAge: 600000, timeout: 14000 },
    );
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (city || !geoDone || cities.length === 0) return;
    const near = coords ? nearestCity(venues, coords.lat, coords.lng) : null;
    setCity(near && cities.includes(near) ? near : cities.includes("Cusco") ? "Cusco" : cities[0]);
  }, [cities, city, geoDone, coords, venues]);
  return { city, setCity, cities, venuesLoading };
}
type LandingCity = ReturnType<typeof useLandingCity>;

function UpcomingMatches({ c }: { c: LandingCity }) {
  const [, setLocation] = useLocation();
  const { city, setCity, cities, venuesLoading } = c;
  const { data: matches = [], isLoading } = useMatches({ city }, !!city);
  const next = matches.slice(0, 3);

  return (
    <section className="space-y-6" aria-label="Próximas pichangas">
      <SectionTitle id="pichangas" aside={city ? <CitySelect value={city} cities={cities} onChange={setCity} /> : undefined}>{city ? `Próximas pichangas en ${city}` : "Próximas pichangas"}</SectionTitle>
      {venuesLoading || isLoading || (!city && cities.length > 0) ? (
        <div className="grid grid-cols-1 gap-3" role="status" aria-label="Cargando pichangas">
          {[0, 1, 2].map((i) => <MatchCardSkeleton key={i} row />)}
        </div>
      ) : next.length > 0 ? (
        <ul className="grid grid-cols-1 gap-3" aria-label="Pichangas">
          {next.map((m) => (
            <li key={m.id}>
              <MatchCard row match={m} onOpen={() => setLocation(PLAY_ROUTES.match(m))} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-night-muted">
          {city ? `Todavía no hay pichangas publicadas en ${city}.` : "Todavía no hay pichangas publicadas."}
        </p>
      )}
      <Link
        href={city ? `${PLAY_ROUTES.feed}?ciudad=${encodeURIComponent(city)}` : PLAY_ROUTES.feed}
        className="inline-flex min-h-11 items-center gap-2 text-label font-semibold text-night-text"
      >
        <span className="underline underline-offset-4">Ver todos los partidos</span>
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="space-y-6" aria-label="Cómo funciona">
      <SectionTitle id="como-funciona">Cómo funciona</SectionTitle>
      <ol className="grid gap-6 md:grid-cols-3 md:gap-8">
        {LANDING_STEPS.map((step) => (
          <li key={step.title} className="flex items-center gap-4">
            <img src={step.image} alt="" width={64} height={64} loading="lazy" className="size-14 shrink-0 rounded-full" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-body font-bold text-night-text">{step.title}</p>
              <p className="text-label text-night-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Friends() {
  return (
    <section className="grid items-center gap-6 md:grid-cols-2 md:gap-10" aria-label="Con amigos">
      <img src={LANDING_IMAGES.friends} alt="Cancha vista desde arriba" width={1200} height={600} loading="lazy" decoding="async" className="aspect-video h-full w-full rounded-lg object-cover" />
      <div className="space-y-3">
        <NightHeading level={2}>¿Vienes con amigos?</NightHeading>
        <p className="text-body text-night-muted">Reserva cupos extra en un mismo partido y jueguen juntos una nueva pichanga.</p>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="space-y-6" aria-label="Preguntas frecuentes">
      <SectionTitle id="faq">Preguntas frecuentes</SectionTitle>
      <div className="space-y-2">
        {LANDING_FAQ.map((item) => (
          <CollapsibleCard key={item.q} title={item.q} className="border border-night-border bg-white"><p className="text-label text-night-muted">{item.a}</p></CollapsibleCard>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  const linkClass = "inline-flex min-h-8 items-center rounded-sm text-label underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

  return (
    <footer className="bg-night-text text-night-lowest">
      <div className={SHELL}>
        <div className="grid gap-8 py-10 md:grid-cols-2 md:py-12">
          <div className="space-y-4">
            <Link href={ROUTES.root} aria-label="Pichanguito, inicio" className="inline-flex rounded-md bg-white px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <img src={LANDING_IMAGES.logo} alt="" width={480} height={154} loading="lazy" className="h-12 w-auto" />
            </Link>
            <p className="max-w-xs text-label text-white/80">Encuentra pichangas en tu ciudad y reserva tu cupo.</p>
            {LANDING_SOCIAL.some((n) => n.url) && (
              <ul className="flex gap-4">
                {LANDING_SOCIAL.filter((n) => n.url).map((n) => (
                  <li key={n.name}><a href={n.url} target="_blank" rel="noopener noreferrer" aria-label={n.name} className={linkClass}><img src={n.icon} alt="" width={22} height={22} className="size-6" /></a></li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <nav aria-label="Explorar el sitio">
              <h2 className="mb-2 text-label font-bold text-white">Explora</h2>
              <ul>
                {LANDING_NAV.map((item) => (
                  <li key={item.href}><a href={item.href} className={linkClass}>{item.label}</a></li>
                ))}
              </ul>
            </nav>
            <nav aria-label="Información legal">
              <h2 className="mb-2 text-label font-bold text-white">Legal</h2>
              <ul>
                <li><Link href={ROUTES.privacy} className={linkClass}>Privacidad</Link></li>
                <li><Link href={ROUTES.terms} className={linkClass}>Términos de uso</Link></li>
              </ul>
            </nav>
          </div>
        </div>
        <div className="border-t border-white/20 py-6 text-label text-white/80">
          © {new Date().getFullYear()} Pichanguito
        </div>
      </div>
    </footer>
  );
}

export default function Landing() {
  const city = useLandingCity();
  useEffect(() => { document.title = "Pichanguito - Encuentra tu pichanga"; }, []);
  return (
    <div className="landing-page relative min-h-dvh bg-white font-sans text-night-text">
      <Header c={city} />
      <main>
        <Hero c={city} />
        <Band><UpcomingMatches c={city} /></Band>
        <Band tone="soft"><HowItWorks /></Band>
        <Band><Friends /></Band>
        <Band tone="soft"><Faq /></Band>
      </main>
      <Footer />
    </div>
  );
}

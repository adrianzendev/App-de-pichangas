import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MatchCard } from "@/components/pichangas/match-card";
import { CollapsibleCard } from "@/components/pichangas/detail-cards";
import { CitySelect } from "@/components/pichangas/night-ui";
import { LANDING_CITIES, LANDING_FAQ, LANDING_IMAGES, LANDING_NAV, LANDING_SOCIAL, LANDING_STEPS } from "@/lib/landing-content";
import { PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { citiesOf, useMatches, useVenues } from "@/lib/pichangas";

// Pagina principal publica (/): presenta la app, muestra las proximas pichangas reales y lleva a /play. Sin sesion obligatoria.

const SHELL = "mx-auto w-full max-w-container px-page-h";

/** Titulo de seccion con la linea de marca a la derecha. */
function SectionTitle({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div id={id} className="flex scroll-mt-24 items-center gap-4">
      <h2 className="text-heading font-bold text-night-text">{children}</h2>
      <span className="h-0.5 flex-1 bg-brand" aria-hidden />
      {aside}
    </div>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-sticky border-b border-night-border bg-white/90 backdrop-blur">
      <div className={`${SHELL} flex h-16 items-center justify-between gap-6`}>
        <Link href={ROUTES.root} aria-label="Pelota Amarilla, inicio"><img src={LANDING_IMAGES.logo} alt="Pelota Amarilla" width={176} height={46} className="h-10 w-auto mix-blend-multiply" /></Link>
        <nav aria-label="Secciones" className="hidden items-center gap-8 md:flex">
          {LANDING_NAV.map((item) => (
            <a key={item.href} href={item.href} className="text-label font-semibold text-night-text hover:underline">{item.label}</a>
          ))}
        </nav>
        <Button asChild variant="outline" size="sm"><Link href={ROUTES.login}>Ingresar</Link></Button>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className={`${SHELL} grid items-center gap-8 py-10 lg:grid-cols-2 lg:gap-12 lg:py-16`} aria-label="Presentación">
      <div className="space-y-6">
        <h1 className="text-h1 text-night-text">Tu próxima pichanga empieza aquí</h1>
        <p className="text-body text-night-muted">Encuentra un partido en tu ciudad y reserva tu cupo.</p>
        <Button asChild variant="pitch" size="lg"><Link href={PLAY_ROUTES.feed}>Explorar pichangas</Link></Button>
      </div>
      <img
        src={LANDING_IMAGES.hero} alt="Cancha de fútbol 7 de noche con jugadores" width={1200} height={800} decoding="async"
        className="aspect-video w-full rounded-lg object-cover"
      />
    </section>
  );
}

function UpcomingMatches() {
  const [, setLocation] = useLocation();
  const { data: venues = [] } = useVenues();
  const cities = useMemo(() => citiesOf(venues), [venues]);
  const [city, setCity] = useState("");
  // Ciudad inicial: Cusco si existe (la primera plaza de la app); si no, la primera con canchas.
  useEffect(() => {
    if (city || cities.length === 0) return;
    setCity(cities.includes("Cusco") ? "Cusco" : cities[0]);
  }, [cities, city]);
  const { data: matches = [], isLoading } = useMatches({ city }, !!city);
  const next = matches.slice(0, 3);

  return (
    <section className={`${SHELL} space-y-6 py-8`} aria-label="Próximas pichangas">
      <SectionTitle id="pichangas" aside={city ? <CitySelect value={city} cities={cities} onChange={setCity} /> : undefined}>Próximas pichangas</SectionTitle>
      {next.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-3">
          {next.map((m) => (
            <li key={m.id} className="flex">
              <MatchCard match={m} onOpen={() => setLocation(PLAY_ROUTES.match(m))} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-night-muted">{isLoading || !city ? "Cargando pichangas…" : `Todavía no hay pichangas publicadas en ${city}.`}</p>
      )}
    </section>
  );
}

function HowItWorks() {
  return (
    <section className={`${SHELL} space-y-6 py-8`} aria-label="Cómo funciona">
      <SectionTitle id="como-funciona">Cómo funciona</SectionTitle>
      <ol className="grid gap-6 md:grid-cols-3 md:gap-4">
        {LANDING_STEPS.map((step, i) => (
          <li key={step.title} className="flex items-center gap-4">
            <img src={step.image} alt="" width={64} height={64} loading="lazy" className="size-14 shrink-0 rounded-full" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-body font-bold text-night-text">{step.title}</p>
              <p className="text-label text-night-muted">{step.text}</p>
            </div>
            {i < LANDING_STEPS.length - 1 && <ChevronRight className="hidden size-icon-lg shrink-0 text-brand md:block" aria-hidden />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Cities() {
  return (
    <section className={`${SHELL} space-y-6 py-8`} aria-label="Ciudades">
      <SectionTitle>Juega en tu ciudad</SectionTitle>
      <ul className="grid gap-4 sm:grid-cols-2">
        {LANDING_CITIES.map((city) => (
          <li key={city.name}>
            <Link
              href={`${PLAY_ROUTES.feed}?ciudad=${encodeURIComponent(city.name)}`}
              aria-label={`Ver pichangas en ${city.name}`}
              className="block overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <img src={city.image} alt={city.name} width={466} height={141} loading="lazy" className="h-auto w-full" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Friends() {
  return (
    <section className={`${SHELL} grid items-center gap-6 py-8 md:grid-cols-2 md:gap-10`} aria-label="Con amigos">
      <div className="space-y-2">
        <h2 className="text-heading font-bold text-night-text">¿Vienes con amigos?</h2>
        <p className="text-body text-night-muted">Reserva cupos extra en un mismo partido y jueguen juntos una nueva pichanga.</p>
      </div>
      <img src={LANDING_IMAGES.friends} alt="Cancha vista desde arriba" width={1200} height={600} loading="lazy" decoding="async" className="aspect-video w-full rounded-lg object-cover" />
    </section>
  );
}

function Faq() {
  return (
    <section className={`${SHELL} space-y-6 py-8`} aria-label="Preguntas frecuentes">
      <SectionTitle id="faq">Preguntas frecuentes</SectionTitle>
      <div className="space-y-2">
        {LANDING_FAQ.map((item) => (
          <CollapsibleCard key={item.q} title={item.q}><p className="text-label text-night-muted">{item.a}</p></CollapsibleCard>
        ))}
      </div>
    </section>
  );
}

function PlayBanner() {
  return (
    <section className={`${SHELL} py-8`} aria-label="Empieza a jugar">
      <div className="flex flex-col items-start justify-between gap-6 rounded-lg bg-brand p-card-pad text-brand-on sm:flex-row sm:items-center sm:px-10 sm:py-8">
        <p className="text-h2">¿Jugamos?</p>
        <Button asChild size="lg"><Link href={PLAY_ROUTES.feed}>Buscar pichangas</Link></Button>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="mt-8 bg-night-text text-night-lowest">
      <div className={`${SHELL} flex flex-col gap-6 py-8 md:flex-row md:items-center md:justify-between`}>
        <img src={LANDING_IMAGES.logoLight} alt="Pelota Amarilla" width={136} height={37} className="h-10 w-auto self-start" />
        <nav aria-label="Pie de página" className="flex flex-wrap gap-x-8 gap-y-2">
          {LANDING_NAV.map((item) => (
            <a key={item.href} href={item.href} className="text-label hover:underline">{item.label}</a>
          ))}
          <Link href={ROUTES.privacy} className="text-label hover:underline">Privacidad</Link>
          <Link href={ROUTES.terms} className="text-label hover:underline">Términos</Link>
        </nav>
        {LANDING_SOCIAL.some((n) => n.url) && (
          <ul className="flex gap-4">
            {LANDING_SOCIAL.filter((n) => n.url).map((n) => (
              <li key={n.name}><a href={n.url} target="_blank" rel="noopener noreferrer" aria-label={n.name}><img src={n.icon} alt="" width={22} height={22} className="size-6" /></a></li>
            ))}
          </ul>
        )}
      </div>
    </footer>
  );
}

export default function Landing() {
  useEffect(() => { document.title = "Pelota Amarilla - Encuentra tu pichanga"; }, []);
  return (
    <div className="min-h-dvh bg-white font-sans text-night-text">
      <Header />
      <main>
        <Hero />
        <UpcomingMatches />
        <HowItWorks />
        <Cities />
        <Friends />
        <Faq />
        <PlayBanner />
      </main>
      <Footer />
    </div>
  );
}

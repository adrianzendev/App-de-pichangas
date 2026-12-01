import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MatchCard, MatchCardSkeleton } from "@/components/pichangas/match-card";
import { CollapsibleCard } from "@/components/pichangas/detail-cards";
import { CitySelect, NightHeading } from "@/components/pichangas/night-ui";
import { LANDING_CITIES, LANDING_FAQ, LANDING_HERO_PHOTOS, LANDING_IMAGES, LANDING_NAV, LANDING_SOCIAL, LANDING_STEPS } from "@/lib/landing-content";
import { PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { citiesOf, useMatches, useVenues } from "@/lib/pichangas";

// Pagina principal publica (/): presenta la app, muestra las proximas pichangas reales y lleva a /play. Sin sesion obligatoria.

const SHELL = "mx-auto w-full max-w-container px-page-h";
const CONTENT_SECTION = "mx-auto w-full max-w-container px-1.5 py-16 sm:px-page-h lg:px-16";

function SectionTitle({ id, children, aside }: { id?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div id={id} className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3">
      <NightHeading level={2}>{children}</NightHeading>
      {aside}
    </div>
  );
}

function Header() {
  const linkClass = "text-label font-semibold text-night-text underline-offset-4 hover:underline focus-visible:underline";

  return (
    <header className="sticky top-0 z-sticky bg-brand">
      <div className={`${SHELL} flex h-16 items-center justify-between gap-4 md:h-20`}>
        <Link href={ROUTES.root} aria-label="Pelota Amarilla, inicio"><img src={LANDING_IMAGES.logo} alt="Pelota Amarilla" width={480} height={202} className="h-10 w-auto" /></Link>
        <nav aria-label="Secciones" className="ml-auto hidden items-center gap-8 md:mr-4 md:flex">
          {LANDING_NAV.map((item) => (
            <a key={item.href} href={item.href} className={linkClass}>{item.label}</a>
          ))}
        </nav>
        <Link href={ROUTES.login} className={`${linkClass} inline-flex min-h-10 items-center`}>Ingresar</Link>
      </div>
    </header>
  );
}

function Hero() {
  const [activePhoto, setActivePhoto] = useState(0);
  const photo = LANDING_HERO_PHOTOS[activePhoto];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActivePhoto((current) => (current + 1) % LANDING_HERO_PHOTOS.length);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [activePhoto]);

  return (
    <section className="relative isolate grid w-full place-items-center bg-scrim" aria-labelledby="landing-title">
      <img
        src={photo.src} alt={photo.alt} width={photo.width} height={photo.height}
        fetchPriority={activePhoto === 0 ? "high" : "auto"}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-scrim/60" aria-hidden />
      <div className={`${SHELL} relative flex min-h-80 flex-col items-start justify-center gap-5 py-24 text-white md:min-h-96 md:py-32`}>
        <h1 id="landing-title" className="max-w-2xl text-h1">Tu próxima pichanga empieza aquí</h1>
        <p className="max-w-sm text-body">Encuentra un partido en tu ciudad y reserva tu cupo.</p>
        <Button asChild variant="pitch" size="lg" className="bg-white text-night-text hover:bg-gray-50">
          <a href="#pichangas">Ver próximas pichangas <ArrowRight aria-hidden /></a>
        </Button>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-center" role="group" aria-label="Fotos de la portada">
        {LANDING_HERO_PHOTOS.map(({ src, alt }, index) => (
          <button
            key={src}
            type="button"
            aria-label={`Foto ${index + 1}: ${alt}`}
            aria-current={index === activePhoto ? "true" : undefined}
            onClick={() => setActivePhoto(index)}
            className="flex size-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
          >
            <span aria-hidden className={`size-2.5 rounded-full ${index === activePhoto ? "bg-brand" : "bg-white/70"}`} />
          </button>
        ))}
      </div>
    </section>
  );
}

function UpcomingMatches() {
  const [, setLocation] = useLocation();
  const { data: venues = [], isLoading: venuesLoading } = useVenues();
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
    <section className={`${CONTENT_SECTION} space-y-6`} aria-label="Próximas pichangas">
      <SectionTitle id="pichangas" aside={city ? <CitySelect value={city} cities={cities} onChange={setCity} /> : undefined}>Próximas pichangas</SectionTitle>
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
    <section className="border-y border-night-border bg-night-low" aria-label="Cómo funciona">
      <div className={`${CONTENT_SECTION} space-y-6`}>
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
      </div>
    </section>
  );
}

function Cities() {
  return (
    <section className={`${CONTENT_SECTION} space-y-6`} aria-label="Ciudades">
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
    <section className={CONTENT_SECTION} aria-label="Con amigos">
      <div className="grid items-center overflow-hidden rounded-lg border border-night-border md:grid-cols-2">
        <img src={LANDING_IMAGES.friends} alt="Cancha vista desde arriba" width={1200} height={600} loading="lazy" decoding="async" className="aspect-video h-full w-full object-cover" />
        <div className="space-y-3 p-6 md:p-10">
          <NightHeading level={2}>¿Vienes con amigos?</NightHeading>
          <p className="text-body text-night-muted">Reserva cupos extra en un mismo partido y jueguen juntos una nueva pichanga.</p>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className={`${CONTENT_SECTION} space-y-6`} aria-label="Preguntas frecuentes">
      <SectionTitle id="faq">Preguntas frecuentes</SectionTitle>
      <div className="space-y-2">
        {LANDING_FAQ.map((item) => (
          <CollapsibleCard key={item.q} title={item.q} className="border border-night-border bg-transparent"><p className="text-label text-night-muted">{item.a}</p></CollapsibleCard>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  const linkClass = "inline-flex min-h-8 items-center rounded-sm text-label underline-offset-4 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

  return (
    <footer className="mt-8 bg-night-text text-night-lowest">
      <div className={SHELL}>
        <div className="grid gap-8 py-10 md:grid-cols-2 md:py-12">
          <div className="space-y-4">
            <Link href={ROUTES.root} aria-label="Pelota Amarilla, inicio" className="inline-flex rounded-md bg-white px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <img src={LANDING_IMAGES.logo} alt="" width={480} height={202} loading="lazy" className="h-12 w-auto" />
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
        <div className="border-t border-white/20 py-5 text-label text-white/80">
          © {new Date().getFullYear()} Pelota Amarilla
        </div>
      </div>
    </footer>
  );
}

export default function Landing() {
  useEffect(() => { document.title = "Pelota Amarilla - Encuentra tu pichanga"; }, []);
  return (
    <div className="landing-page min-h-dvh bg-white font-sans text-night-text">
      <Header />
      <main>
        <Hero />
        <UpcomingMatches />
        <HowItWorks />
        <Cities />
        <Friends />
        <Faq />
      </main>
      <Footer />
    </div>
  );
}

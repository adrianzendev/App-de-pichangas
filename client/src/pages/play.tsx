import { Overline } from "@/components/ui/overline";
import { ItemTitle } from "@/components/ui/item-title";
import { LinkButton, BackLink } from "@/components/ui/link-button";
import { Tabs } from "@/components/ui/tabs";
import { Chip } from "@/components/ui/chip";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DEFAULT_CITY } from "@/lib/pichangas";
import { CURRENT_USER_KEY } from "@/lib/query-keys";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { surfaceClass } from "@/components/pichangas/surface";
import { Link, Redirect, useLocation, useRoute } from "wouter";
import { BrandLogo } from "@/components/brand-logo";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpDown, Search, SlidersHorizontal, Ticket, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/ui/user-avatar";
import { MatchCard, MatchCardSkeleton } from "@/components/pichangas/match-card";
import { TicketRow } from "@/components/pichangas/ticket-row";
import { MatchDetailView } from "@/components/pichangas/match-detail";
import { MatchCheckoutView } from "@/components/pichangas/match-checkout";
import { ChatsView } from "@/components/pichangas/chats-view";
import { MatchPassView } from "@/components/pichangas/match-pass";
import { CitySelect, NightEmpty, NightHeading, NightMenu } from "@/components/pichangas/night-ui";
import { DetailSkeleton, LoadError, NightScreen, NightSkeleton, TicketRowSkeleton } from "@/components/pichangas/night-states";
import { pluralizeEs } from "@/lib/pluralize";

import { PlayerShell } from "@/components/pichangas/player-shell";
import { HostMatchPage } from "@/components/pichangas/host-match-page";
import { HostView } from "@/components/pichangas/host-view";
import { MobileSubHeader } from "@/components/pichangas/mobile-sub-header";
import { PAGE_NARROW } from "@/components/pichangas/night-ui";
import { NoMatchesIcon } from "@/components/pichangas/no-matches-icon";
import { ProfilePhoto } from "@/components/pichangas/profile-photo";
import { ProfileForm } from "@/components/pichangas/profile-form";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MQ } from "@/lib/breakpoints";
import { logout } from "@/lib/logout";
import { markMatchSeen } from "@/lib/seen-matches";
import { backTarget, leaveWith, rememberListRoute } from "@/lib/nav-origin";
import { rememberPostLogin } from "@/lib/post-login";
import { cn } from "@/lib/utils";
import { ADMIN_ROUTES, PLAY_PATTERNS, PLAY_RESERVED, PLAY_ROUTES, ROUTES, matchIdFromParam } from "@/lib/routes";
import {
  FORMAT_LABEL, FORMAT_OPTIONS, GENDER_LABEL, GENDER_OPTIONS, LEVEL_LABEL, LEVEL_OPTIONS, SORT_OPTIONS, WHEN_OPTIONS, useDisabledFilters, citiesOf, dayLabel, hasEnded, loadCity, saveCity, searchAndSort,
  useMatches, useMyMatches, usePlayerProfile, useVenues,
  type MatchFilters, type MatchSort, type MatchSummary,
} from "@/lib/pichangas";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";

interface CurrentUser {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  /** Telefono de contacto (columna users.whatsapp). */
  whatsapp?: string | null;
  userType?: string;
}

// Los filtros sobreviven al abrir un partido y volver (en movil el feed se desmonta al entrar al detalle).
let savedFilters: MatchFilters = { city: loadCity() };

/** Un grupo del panel de filtros: rotulo y sus pildoras. */
function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Overline>{label}</Overline>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function CardsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <span role="status" className="sr-only">Cargando pichangas…</span>
      {[0, 1, 2].map((i) => <MatchCardSkeleton key={i} row />)}
    </div>
  );
}

// ───────────── Feed: partidos abiertos ─────────────

const FEED_VIEWS = [
  { id: "available", label: "Próximas" },
  { id: "history", label: "Pasadas" },
] as const;
type FeedView = (typeof FEED_VIEWS)[number]["id"];

type DayFilter = "today" | "tomorrow";

// Los filtros viajan en la URL (?distrito=Miraflores&dia=hoy&q=...): una busqueda se puede compartir y sobrevive a recargar.
const URL_KEYS = { district: "distrito", format: "formato", level: "nivel", gender: "genero" } as const;
const DAY_PARAM: Record<DayFilter, string> = { today: "hoy", tomorrow: "manana" };

function readUrl() {
  const q = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
  const filters: Partial<MatchFilters> = {};
  for (const [key, param] of Object.entries(URL_KEYS)) { const v = q.get(param); if (v) (filters as Record<string, string>)[key] = v; }
  const city = q.get("ciudad");
  if (city) filters.city = city;
  const dayParam = q.get("dia");
  const day = (Object.keys(DAY_PARAM) as DayFilter[]).find((d) => DAY_PARAM[d] === dayParam);
  return { filters, query: q.get("q") ?? "", day };
}

function FeedScreen({ selectedId, userId, isDesktop }: { selectedId?: string; userId: string; isDesktop: boolean }) {
  const [, setLocation] = useLocation();
  const [fromUrl] = useState(readUrl);
  const [filters, setFilters] = useState<MatchFilters>({ ...savedFilters, ...fromUrl.filters });
  const [query, setQuery] = useState(fromUrl.query);
  const [sort, setSort] = useState<MatchSort>("time");
  const [day, setDay] = useState<DayFilter | undefined>(fromUrl.day);
  const [advanced, setAdvanced] = useState(false);
  const update = (f: MatchFilters) => { savedFilters = f; setFilters(f); };
  const toggle = (key: keyof MatchFilters, value: string) => update({ ...filters, [key]: filters[key] === value ? undefined : value });

  // Refleja los filtros en la URL sin crear entradas de historial (replaceState) y conserva la ruta actual.
  useEffect(() => {
    const q = new URLSearchParams();
    if (filters.city && filters.city !== DEFAULT_CITY) q.set("ciudad", filters.city);
    for (const [key, param] of Object.entries(URL_KEYS)) { const v = (filters as Record<string, string | undefined>)[key]; if (v) q.set(param, v); }
    if (day) q.set("dia", DAY_PARAM[day]);
    if (query.trim()) q.set("q", query.trim());
    const qs = q.toString();
    const next = location.pathname + (qs ? `?${qs}` : "") + location.hash;
    if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", next);
  }, [filters, day, query]);

  const { data: venues = [] } = useVenues();
  const off = useDisabledFilters();
  const shown = <T extends { id: string }>(kind: string, options: T[]) => options.filter((o) => !off.has(`${kind}:${o.id}`));
  const cities = useMemo(() => citiesOf(venues), [venues]);
  // Normaliza enlaces con una ciudad abreviada si solo hay una coincidencia.
  useEffect(() => {
    if (cities.length === 0 || !filters.city || cities.includes(filters.city)) return;
    const requested = filters.city.trim().toLocaleLowerCase("es");
    const candidates = requested ? cities.filter((name) => name.toLocaleLowerCase("es").startsWith(requested)) : [];
    const stored = loadCity();
    const resolved = candidates.length === 1 ? candidates[0] : cities.includes(stored) ? stored : cities[0];
    const district = venues.some((venue) => venue.city === resolved && venue.district === filters.district) ? filters.district : undefined;
    update({ ...filters, city: resolved, district });
  }, [cities, filters, venues]); // eslint-disable-line react-hooks/exhaustive-deps
  const city = filters.city ?? DEFAULT_CITY;
  const districts = useMemo(
    () => Array.from(new Set(venues.filter((v) => v.city === city).map((v) => v.district))).sort((a, b) => a.localeCompare(b, "es")),
    [venues, city],
  );
  // Pestanas del feed: Proximas (no empezaron o en curso) y Pasadas (ya terminaron); mismo vocabulario que Mis entradas.
  const [view, setView] = useState<FeedView>("available");
  const { data: available, isLoading: loadingAvailable, isError: errorAvailable, isFetching: fetchingAvailable, refetch: refetchAvailable } = useMatches(filters);
  const { data: past, isLoading: loadingPast, isError: errorPast, isFetching: fetchingPast, refetch: refetchPast } = useMatches({ ...filters, history: "1" }, view === "history");
  const matches = view === "history" ? past : available;
  const isLoading = view === "history" ? loadingPast : loadingAvailable;
  const isError = view === "history" ? errorPast : errorAvailable;
  const refetch = view === "history" ? refetchPast : refetchAvailable;
  const retrying = view === "history" ? fetchingPast : fetchingAvailable;
  const { data: mine = [] } = useMyMatches();
  const paidById = useMemo(() => new Map(mine.map((m) => [m.id, !!m.playerPaid])), [mine]);

  const visible = useMemo(() => {
    let list = searchAndSort(matches ?? [], query, sort);
    // Historial: lo mas reciente primero (el orden por hora es ascendente).
    if (view === "history" && sort === "time") list = [...list].reverse();
    if (day) list = list.filter((m) => dayLabel(m.startsAt) === (day === "today" ? "Hoy" : "Mañana"));
    return list;
  }, [matches, query, sort, day, view]);

  const hasFilters = Boolean(query.trim() || day || filters.district || filters.format || filters.level || filters.gender);
  const clearAll = () => { setQuery(""); setDay(undefined); update({ city }); };
  const changeCity = (next: string) => { saveCity(next); setQuery(""); setDay(undefined); update({ city: next }); };
  const openDetail = (id: string) => {
    markMatchSeen(id);
    setLocation(PLAY_ROUTES.match((matches ?? []).find((x) => x.id === id) ?? id));
  };

  const dayText = day === "today" ? "Hoy" : day === "tomorrow" ? "Mañana" : undefined;
  const activeFilters: { id: string; label: string; clear: () => void }[] = [
    ...(filters.district ? [{ id: "district", label: filters.district, clear: () => update({ ...filters, district: undefined }) }] : []),
    ...(dayText ? [{ id: "day", label: dayText, clear: () => setDay(undefined) }] : []),
    ...(filters.format ? [{ id: "format", label: FORMAT_LABEL[filters.format] ?? filters.format, clear: () => update({ ...filters, format: undefined }) }] : []),
    ...(filters.level ? [{ id: "level", label: LEVEL_LABEL[filters.level] ?? filters.level, clear: () => update({ ...filters, level: undefined }) }] : []),
    ...(filters.gender ? [{ id: "gender", label: GENDER_LABEL[filters.gender] ?? filters.gender, clear: () => update({ ...filters, gender: undefined }) }] : []),
  ];

  const feed = (
    <NightScreen>
      {isDesktop ? (
        <div className="flex items-center justify-between gap-4">
          <NightHeading>Pichangas</NightHeading>
          <CitySelect value={city} cities={cities} onChange={changeCity} />
        </div>
      ) : (
        // En movil el titulo de la pagina queda solo para lectores de pantalla.
        <NightHeading className="sr-only">Pichangas</NightHeading>
      )}

      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-icon-lg -translate-y-1/2 text-night-muted" aria-hidden />
          <Input shape="pill" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar cancha, distrito o nivel…" aria-label="Buscar partidos" className="pl-11 pr-14" />
          <IconButton
            size="sm"
            aria-label={activeFilters.length > 0 ? `Filtros (${activeFilters.length} ${pluralizeEs(activeFilters.length, "activo")})` : "Filtros"}
            aria-expanded={advanced}
            aria-controls={advanced ? "feed-filters" : undefined}
            onClick={() => setAdvanced((v) => !v)}
            className={cn("absolute right-3 top-1/2 -translate-y-1/2 text-pitch hover:bg-night-highest", advanced && "bg-night-highest")}
          >
            <SlidersHorizontal className="size-icon-lg" aria-hidden />
            {activeFilters.length > 0 && (
              <Badge variant="brand" size="sm" className="absolute -right-2 -top-2 min-w-badge-sm text-center" aria-hidden>{activeFilters.length}</Badge>
            )}
          </IconButton>
        </div>

        {activeFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtros activos">
            {activeFilters.map((f) => (
              <Chip size="sm" key={f.id} active onClick={f.clear} aria-pressed={undefined} aria-label={`Quitar filtro ${f.label}`}>
                {f.label}
                <X className="size-icon-sm" aria-hidden />
              </Chip>
            ))}
            <LinkButton className="px-1 text-caption hover:text-night-text" onClick={clearAll}>Limpiar filtros</LinkButton>
          </div>
        )}

        {advanced && (
          <div id="feed-filters" className={cn(surfaceClass(), "space-y-3 p-3")} role="group" aria-label="Filtros">
            <FilterGroup label="Distrito">
              <Chip size="sm" active={!filters.district} onClick={() => update({ ...filters, district: undefined })}>Todos</Chip>
              {districts.map((d) => <Chip size="sm" pin key={d} active={filters.district === d} onClick={() => toggle("district", d)}>{d}</Chip>)}
            </FilterGroup>
            {shown("when", WHEN_OPTIONS).length > 0 && (
              <FilterGroup label="Cuándo">
                {shown("when", WHEN_OPTIONS).map((o) => <Chip size="sm" key={o.id} active={day === o.id} onClick={() => setDay(day === o.id ? undefined : (o.id as DayFilter))}>{o.label}</Chip>)}
              </FilterGroup>
            )}
            {shown("format", FORMAT_OPTIONS).length > 0 && <FilterGroup label="Formato">
              {shown("format", FORMAT_OPTIONS).map((o) => <Chip size="sm" key={o.id} active={filters.format === o.id} onClick={() => toggle("format", o.id)}>{o.label}</Chip>)}
            </FilterGroup>}
            {shown("level", LEVEL_OPTIONS).length > 0 && <FilterGroup label="Nivel">
              {shown("level", LEVEL_OPTIONS).map((o) => <Chip size="sm" key={o.id} active={filters.level === o.id} onClick={() => toggle("level", o.id)}>{o.label}</Chip>)}
            </FilterGroup>}
            {shown("gender", GENDER_OPTIONS).length > 0 && <FilterGroup label="Quién juega">
              {shown("gender", GENDER_OPTIONS).map((o) => <Chip size="sm" key={o.id} active={filters.gender === o.id} onClick={() => toggle("gender", o.id)}>{o.label}</Chip>)}
            </FilterGroup>}
          </div>
        )}
      </div>

      <section aria-labelledby="feed-heading" className="flex flex-1 flex-col gap-3">
        <NightHeading level={2} className="sr-only"><span id="feed-heading">{view === "history" ? "Pichangas pasadas" : "Pichangas próximas"}</span></NightHeading>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Tabs ariaLabel="Pichangas" tabs={FEED_VIEWS.map((v) => ({ ...v, count: v.id === view && !isLoading && !isError ? visible.length : undefined }))} value={view} onChange={setView} panelId="feed-panel" />
            {/* role=status: un lector de pantalla anuncia el nuevo conteo al cambiar un filtro, sin mover el foco. */}
            <span role="status" className="sr-only">{isLoading || isError ? "" : `${visible.length} ${pluralizeEs(visible.length, "pichanga encontrada", "pichangas encontradas")}`}</span>
          </div>
          <NightMenu value={sort} options={SORT_OPTIONS} onSelect={setSort} ariaLabel="Ordenar partidos" trigger={<>Ordenar<ArrowUpDown className="size-icon-md" aria-hidden /></>} />
        </div>

        <div id="feed-panel" role="tabpanel" aria-label={FEED_VIEWS.find((v) => v.id === view)?.label} className="flex flex-1 flex-col">
          {isLoading ? (
            <CardsSkeleton />
          ) : isError ? (
            <LoadError title="No pudimos cargar las pichangas" onRetry={() => void refetch()} retrying={retrying} />
          ) : visible.length === 0 ? (
            <NightEmpty
              icon={<NoMatchesIcon />}
              title={hasFilters ? "No hay pichangas con esos filtros" : view === "history" ? "Todavía no hay historial" : "Todavía no hay pichangas convocadas"}
              description={hasFilters ? "Prueba con otro distrito o quita algún filtro." : "Vuelve en un rato: se arman todos los días."}
              action={hasFilters ? <Button onClick={clearAll}>Quitar filtros</Button> : undefined}
            />
          ) : (
            <ul className="grid grid-cols-1 gap-3" aria-label="Pichangas">
              {visible.map((m) => (
                <li key={m.id}>
                  <MatchCard row match={m} paid={paidById.get(m.id)} onOpen={openDetail} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </NightScreen>
  );

  // Escritorio: abrir una pichanga reemplaza TODA la pantalla del feed (sin buscador ni filtros) y usa todo el ancho.
  if (isDesktop && selectedId) {
    return (
      <PlayerShell active="feed">
        <div className="flex w-full flex-1 flex-col space-y-3 py-6">
          <BackLink label="Volver a las pichangas" onClick={() => leaveWith(() => setLocation(PLAY_ROUTES.feed))} />
          <MatchDetailView key={selectedId} matchId={selectedId} currentUserId={userId} />
        </div>
      </PlayerShell>
    );
  }

  return (
    <PlayerShell active="feed" headerAction={!isDesktop ? <CitySelect value={city} cities={cities} onChange={changeCity} /> : undefined}>
      {feed}
    </PlayerShell>
  );
}

// ───────────── Mis partidos ─────────────

const MINE_TABS = [
  { id: "upcoming", label: "Próximas" },
  { id: "past", label: "Pasadas" },
] as const;

function MineView() {
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const { data: all = [], isLoading, isError, refetch, isRefetching } = useMyMatches();
  // Solo cuentan los partidos en los que ya estoy inscrito (cupo pagado); un cupo sin pagar no es una inscripcion.
  const data = useMemo(() => all.filter((m) => m.playerPaid), [all]);

  const { upcoming, past } = useMemo(() => {
    // Vigente = no terminado: una entrada de un partido en juego sigue en "Próximas" (el QR se muestra en la puerta).
    const isUpcoming = (m: MatchSummary) => !hasEnded(m) && m.status !== "cancelled" && m.status !== "finished";
    return { upcoming: data.filter(isUpcoming), past: data.filter((m) => !isUpcoming(m)).reverse() };
  }, [data]);
  const list = tab === "upcoming" ? upcoming : past;
  const counts = { upcoming: upcoming.length, past: past.length };
  const panelId = "mine-panel";

  return (
    <NightScreen>
      <NightHeading>Mis entradas</NightHeading>
      <Tabs ariaLabel="Mis entradas" panelId={panelId} tabs={MINE_TABS.map((m) => ({ ...m, count: isLoading || isError ? undefined : counts[m.id] }))} value={tab} onChange={setTab} />
      {/* role=status: un lector de pantalla anuncia el conteo al cambiar de pestana, sin mover el foco. */}
      <span role="status" className="sr-only">
        {isLoading || isError ? "" : `${list.length} ${pluralizeEs(list.length, "entrada")} ${tab === "upcoming" ? pluralizeEs(list.length, "próxima") : pluralizeEs(list.length, "pasada")}`}
      </span>

      <div id={panelId} role="tabpanel" aria-label={tab === "upcoming" ? "Entradas próximas" : "Entradas pasadas"} className="flex flex-1 flex-col">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3" aria-busy="true" aria-live="polite">
            <span className="sr-only">Cargando tus entradas…</span>
            {[0, 1, 2].map((i) => <TicketRowSkeleton key={i} />)}
          </div>
        ) : isError ? (
          <LoadError title="No pudimos cargar tus entradas" onRetry={() => void refetch()} retrying={isRefetching} />
        ) : list.length === 0 ? (
          <NightEmpty
            icon={tab === "upcoming" ? <NoMatchesIcon /> : <Ticket className="size-icon-empty" />}
            title={tab === "upcoming" ? "No tienes entradas próximas" : "Aún no tienes entradas pasadas"}
            description={tab === "upcoming" ? "Busca una pichanga y compra tu entrada." : undefined}
            action={tab === "upcoming" ? <Button onClick={() => setLocation(PLAY_ROUTES.feed)}>Buscar partidos</Button> : undefined}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3" aria-label={tab === "upcoming" ? "Entradas próximas" : "Entradas pasadas"}>
            {list.map((m) => (
              <li key={m.id}>
                <TicketRow match={m} onOpen={() => setLocation(PLAY_ROUTES.pass(m))} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </NightScreen>
  );
}

// ───────────── Perfil ─────────────

function ProfileView({ user }: { user: CurrentUser }) {
  const { data: playerProfile, isLoading, isError, refetch, isRefetching } = usePlayerProfile();
  const isHost = !!playerProfile?.isHost;
  return (
    // Pegado a la izquierda, junto al menu (como Mis partidos y el detalle): ancho de lectura sin centrar.
    <NightScreen className="w-full max-w-content">
      {/* Hasta saber si es anfitrion el titulo es "Perfil": sin parpadeo de "Perfil de anfitrion". */}
      <NightHeading>{isHost ? "Perfil de anfitrión" : "Perfil"}</NightHeading>
      <section className="flex items-center gap-4" aria-label="Tu cuenta">
        <ProfilePhoto name={user.name} avatar={user.avatar} />
        <div className="min-w-0">
          <ItemTitle as="p" truncate>{user.name}</ItemTitle>
          <p className="truncate text-body text-night-muted">{user.email}</p>
        </div>
      </section>
      {isLoading ? (
        <div className="space-y-field-gap" aria-busy="true" aria-live="polite">
          <span className="sr-only">Cargando tu perfil…</span>
          {[0, 1, 2, 3, 4].map((i) => <NightSkeleton key={i} className="h-field w-full rounded-control" />)}
        </div>
      ) : isError || !playerProfile ? (
        <LoadError title="No pudimos cargar tu perfil" onRetry={() => void refetch()} retrying={isRefetching} />
      ) : (
        <ProfileForm user={user} profile={isHost ? "host" : "player"} />
      )}
      {/* Cerrar sesion va aparte del guardado. */}
      <Button variant="danger-outline" className="w-full" onClick={() => void logout()}>
        Cerrar sesión
      </Button>
    </NightScreen>
  );
}

// ───────────── Detalle en movil: pantalla completa ─────────────

function MatchPage({ matchId, userId }: { matchId: string; userId: string | undefined }) {
  return (
    <div className="flex min-h-dvh flex-col bg-night font-satoshi text-night-text">
      <MobileSubHeader title="Detalle del partido" />
      <div className="flex flex-1 flex-col"><MatchDetailView matchId={matchId} currentUserId={userId} titleLevel={2} /></div>
    </div>
  );
}

/** Escritorio, visitante sin cuenta: el detalle centrado con margen lateral (logo a la pagina principal arriba), sin el menu del jugador. */
function GuestMatchPage({ matchId }: { matchId: string }) {
  return (
    <div className="flex min-h-dvh flex-col bg-night font-satoshi text-night-text">
      <div className="mx-auto flex w-full max-w-container flex-1 flex-col px-page-h py-6">
        <Link href={ROUTES.root} aria-label="Pichanguito, ir al inicio" className="mb-6 inline-flex self-start rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <BrandLogo size="md" />
        </Link>
        <div className="flex flex-1 flex-col"><MatchDetailView matchId={matchId} currentUserId={undefined} /></div>
      </div>
    </div>
  );
}

// ───────────── Confirmar y pagar (movil: pantalla aparte) ─────────────

function PayPage({ matchId, user }: { matchId: string; user: CurrentUser }) {
  const [, setLocation] = useLocation();
  return (
    <div className="flex min-h-dvh flex-col bg-night font-satoshi text-night-text">
      <MobileSubHeader title="Confirmar y pagar" onBack={() => setLocation(PLAY_ROUTES.match(matchId))} />
      <div className="flex flex-1 flex-col"><MatchCheckoutView matchId={matchId} me={user} /></div>
    </div>
  );
}

// ───────────── Pase digital (despues de pagar) ─────────────

function PassPage({ matchId, user }: { matchId: string; user: CurrentUser }) {
  const [, setLocation] = useLocation();
  const { data: hostProfile } = usePlayerProfile();
  return (
    <div className="flex min-h-dvh flex-col bg-night font-satoshi text-night-text">
      <MobileSubHeader title="Mi entrada" onBack={() => setLocation(hostProfile?.isHost ? PLAY_ROUTES.host : PLAY_ROUTES.mine)} />
      <div className="flex flex-1 flex-col"><MatchPassView matchId={matchId} me={user} /></div>
    </div>
  );
}

// ───────────── Pagina ─────────────

export default function PlayPage() {
  const [location, setLocation] = useLocation();
  const isDesktop = useMediaQuery(MQ.lg);
  const [, matchParams] = useRoute<{ id: string }>(PLAY_PATTERNS.match);
  const [, passParams] = useRoute<{ id: string }>(PLAY_PATTERNS.pass);
  const [, payParams] = useRoute<{ id: string }>(PLAY_PATTERNS.pay);
  const [, chatParams] = useRoute<{ id: string }>(PLAY_PATTERNS.chat);
  const { data: user, isLoading } = useQuery<CurrentUser | null>({ queryKey: CURRENT_USER_KEY });
  const { data: hostProfile } = usePlayerProfile();

  // Recuerda la ultima pantalla de lista para que "Volver" del detalle regrese ahi.
  useEffect(() => { rememberListRoute(location); }, [location]);

  // El segmento de la URL es `slug-id8`; las pantallas trabajan con el id corto (el servidor lo resuelve).
  const reserved = (PLAY_RESERVED as readonly string[]).includes(matchParams?.id ?? "");
  const matchId = matchParams?.id && !reserved ? matchIdFromParam(matchParams.id) : undefined;
  const passId = passParams?.id ? matchIdFromParam(passParams.id) : undefined;
  const payId = payParams?.id ? matchIdFromParam(payParams.id) : undefined;
  // El detalle de un partido se puede ver sin cuenta (enlace compartido en redes o grupos); reservar, pagar, el pase y los chats piden sesion.
  const guestMatchView = !!matchId;

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      if (guestMatchView) return;
      // Recuerda a que partido iba (enlace compartido): tras iniciar sesion vuelve ahi, no al feed.
      rememberPostLogin(location + window.location.search);
      setLocation(ROUTES.login, { replace: true });
    } else if (user.userType === "admin") setLocation(ADMIN_ROUTES.overview, { replace: true });
  }, [isLoading, user, guestMatchView, setLocation]);

  // Mismo esqueleto que las pantallas de detalle: la sesion y el contenido cargan sin cambiar de aspecto (antes: spinner y luego esqueleto).
  if (isLoading || (!user && !guestMatchView) || user?.userType === "admin") return <div className="min-h-dvh bg-night px-page-h py-6"><DetailSkeleton className={PAGE_NARROW} /></div>;
  // Visitante sin cuenta: solo el detalle del partido; "Unirme" lo lleva a iniciar sesion y vuelve aqui.
  if (!user) return isDesktop ? <GuestMatchPage matchId={matchId!} /> : <MatchPage matchId={matchId!} userId={undefined} />;

  // Confirmar y pagar: en movil es pantalla aparte; en escritorio vive en el shell del jugador, pegado a la izquierda como el detalle.
  if (payId && !isDesktop) return <PayPage matchId={payId} user={user} />;
  if (payId) {
    return (
      <PlayerShell active="feed">
        <div className="flex w-full flex-1 flex-col space-y-3 py-6">
          <BackLink label="Volver al partido" onClick={() => setLocation(PLAY_ROUTES.match(payId))} />
          <MatchCheckoutView matchId={payId} me={user} />
        </div>
      </PlayerShell>
    );
  }

  // Pase digital: en movil es pantalla aparte (sin barra inferior); en escritorio vive en el shell del jugador.
  if (passId && !isDesktop) return <PassPage matchId={passId} user={user} />;
  if (passId) {
    return (
      <PlayerShell active={hostProfile?.isHost ? "host" : "mine"}>
        <div className="flex flex-1 flex-col space-y-3 py-6 xl:space-y-5 xl:py-12">
          <h1 className="sr-only">Mi entrada</h1>
          {/* Un anfitrion no tiene "Mis entradas": su panel es "Mis partidos" (ver el redirect de PLAY_ROUTES.mine). */}
          <BackLink
            label={hostProfile?.isHost ? "Volver a mis partidos" : "Volver a mis entradas"}
            onClick={() => setLocation(hostProfile?.isHost ? PLAY_ROUTES.host : PLAY_ROUTES.mine)}
          />
          <MatchPassView matchId={passId} me={user} />
        </div>
      </PlayerShell>
    );
  }

  // Movil: el detalle es una pantalla aparte, sin barra inferior.
  if (matchId && !isDesktop) return <MatchPage matchId={matchId} userId={user.id} />;

  // Seccion exacta (`/play/host` o `/play/host/...`), no por prefijo: un partido "hostal-…" no es la seccion host.
  const inSection = (base: string) => location === base || location.startsWith(base + "/");
  if (inSection(PLAY_ROUTES.mine)) {
    // "Mis entradas" es del jugador: un anfitrion va a su panel "Mis partidos".
    if (hostProfile?.isHost) return <Redirect to={PLAY_ROUTES.host} />;
    return <PlayerShell active="mine"><MineView /></PlayerShell>;
  }
  if (inSection(PLAY_ROUTES.chats)) {
    return (
      // Movil con un chat abierto: sin cabecera ni barra inferior, el chat ocupa toda la pantalla.
      <PlayerShell active="chats" hideMobileBar={!isDesktop && !!chatParams?.id}>
        <ChatsView selectedId={chatParams?.id ? matchIdFromParam(chatParams.id) : undefined} me={user} isDesktop={isDesktop} />
      </PlayerShell>
    );
  }
  if (inSection(PLAY_ROUTES.hostNew)) {
    return <PlayerShell active="host"><HostMatchPage /></PlayerShell>;
  }
  if (inSection(PLAY_ROUTES.host)) {
    return <PlayerShell active="host"><HostView /></PlayerShell>;
  }
  if (inSection(PLAY_ROUTES.profile)) {
    return <PlayerShell active="profile"><ProfileView user={user} /></PlayerShell>;
  }
  return <FeedScreen selectedId={matchId} userId={user.id} isDesktop={isDesktop} />;
}

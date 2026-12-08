import { ChipGroup } from "@/components/ui/chip";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { type AdminSettableStatus } from "@shared/status";
import { CURRENT_USER_KEY } from "@/lib/query-keys";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CircleDollarSign, Receipt, Search, Wallet, Gauge, Globe2, LayoutDashboard, SlidersHorizontal, ListChecks, MapPin, ScrollText, Users, type LucideIcon, Settings } from "lucide-react";
import { ListScreen } from "@/components/ui/list-screen";
import { PageLoader } from "@/components/ui/spinner";
import { AdminActionsTd, AdminActionsTh, AdminConfirm, AdminHeader, AdminMetric, AdminPanel, AdminSub, AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr, useFormRoute } from "@/components/pichangas/admin-ui";
import { LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { NightHeading } from "@/components/pichangas/night-ui";
import { UserAvatar } from "@/components/ui/user-avatar";
import { GoalkeeperIcon, isGoalkeeper } from "@/components/pichangas/goalkeeper-icon";

import { LOGOUT_ACTION, PlayerShell, type ShellItem } from "@/components/pichangas/player-shell";
import { toast } from "@/hooks/use-toast";
import { copyWithToast } from "@/lib/clipboard";
import { SITE_URL } from "@shared/site";
import { startImpersonation } from "@/lib/impersonation";
import { ADMIN_ROUTES, PLAY_ROUTES, ROUTES } from "@/lib/routes";
import { MatchForm } from "@/components/pichangas/match-form";
import { AdminVenueForm, AdminPlayerForm } from "@/components/pichangas/admin-forms";
import { AdminGeoView } from "@/components/pichangas/admin-geo";
import { AdminFiltersView } from "@/components/pichangas/admin-filters";
import { AdminRulesView } from "@/components/pichangas/admin-rules";
import { AdminPaymentsView } from "@/components/pichangas/admin-payments";
import { AdminAdminsView } from "@/components/pichangas/admin-admins";
import { AdminAccountsView } from "@/components/pichangas/admin-accounts";
import {
  cancelMatchRequest, createMatchRequest, createPlayerRequest, createVenueRequest, deleteMatchRequest, deletePlayerRequest, deleteVenueRequest,
  setPlayerHostRequest, setPlayerStatusRequest, setVenueActiveRequest, updateMatchRequest, updatePlayerRequest, updateVenueRequest,
  useAdminAction, useAdminMatches, useAdminOverview, useAdminPlayers, useAdminReceipts, useAdminVenues,
  type AdminMatch, type AdminMatchInput, type AdminPlayer, type AdminPlayerInput, type AdminVenue, type AdminVenueInput,
} from "@/lib/admin-pichangas";
import { FORMAT_LABEL, SURFACE_LABEL, dayLabel, priceLabel, time12Label, venueAddressText } from "@/lib/pichangas";
import { getTimeAgo } from "@/lib/connection-utils";
import { fmtDateShort, LIMA_TZ } from "@/lib/date-format";
import { pluralizeEs } from "@/lib/pluralize";
import { errorText, formNotices, resultToasts } from "@/lib/mutation-toasts";
import { Button } from "@/components/ui/button";

const NAV: ShellItem[] = [
  { id: "overview", label: "Resumen", icon: LayoutDashboard, path: ADMIN_ROUTES.overview },
  { id: "matches", label: "Partidos", icon: CalendarDays, path: ADMIN_ROUTES.matches },
  { id: "payments", label: "Pagos", icon: Receipt, path: ADMIN_ROUTES.payments },
  { id: "accounts", label: "Cuentas", icon: Wallet, path: ADMIN_ROUTES.accounts },
  {
    id: "users", label: "Usuarios", icon: Users, path: ADMIN_ROUTES.players,
    children: [
      { id: "players", label: "Jugadores", icon: Users, path: ADMIN_ROUTES.players },
      { id: "hosts", label: "Anfitriones", icon: Users, path: ADMIN_ROUTES.hosts },
      { id: "goalkeepers", label: "Guardametas", icon: Users, path: ADMIN_ROUTES.goalkeepers },
      { id: "admins", label: "Administradores", icon: Users, path: ADMIN_ROUTES.admins },
    ],
  },
  { id: "rules", label: "Reglas", icon: ScrollText, path: ADMIN_ROUTES.rules },
  { id: "geo", label: "Geografía", icon: Globe2, path: ADMIN_ROUTES.geo },
  { id: "filters", label: "Filtros", icon: SlidersHorizontal, path: ADMIN_ROUTES.filters },
  {
    id: "settings", label: "Ajustes", icon: Settings, path: ADMIN_ROUTES.venues,
    children: [{ id: "venues", label: "Canchas", icon: MapPin, path: ADMIN_ROUTES.venues }],
  },
];

// El admin solo tiene "Cerrar sesión": no hay perfil editable en este panel.
const ACCOUNT_ACTIONS = [LOGOUT_ACTION];


// ───────────── Resumen ─────────────

function OverviewView() {
  const [, setLocation] = useLocation();
  const { data, isLoading, isError, isRefetching, refetch } = useAdminOverview();

  if (isError) return <LoadError title="No pudimos cargar el resumen" onRetry={() => refetch()} retrying={isRefetching} icon={<ListChecks className="size-icon-empty" />} />;
  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => <NightSkeleton key={i} className="h-28" />)}
      </div>
    );
  }
  const maxMatches = Math.max(1, ...data.byCity.map((c) => c.matches));
  const kpis: { title: string; value: string | number; icon: LucideIcon; subtitle: string; id: string }[] = [
    { id: "players", title: "Jugadores", value: data.players, icon: Users, subtitle: "Cuentas registradas" },
    { id: "upcoming", title: "Partidos próximos", value: data.upcomingMatches, icon: CalendarDays, subtitle: `${data.totalMatches} en total, ${data.cancelledMatches} ${pluralizeEs(data.cancelledMatches, "cancelado")}` },
    { id: "occupancy", title: "Ocupación", value: `${data.occupancy}%`, icon: Gauge, subtitle: "Entradas llenas en partidos próximos" },
    { id: "waitlist", title: "Suplentes en espera", value: data.waitlistTotal, icon: ListChecks, subtitle: "Entran si alguien se baja" },
    { id: "venues", title: "Canchas activas", value: data.activeVenues, icon: MapPin, subtitle: data.pendingVenues > 0 ? `${data.pendingVenues} por revisar` : "Todas revisadas" },
    { id: "revenue", title: "Cuotas estimadas", value: priceLabel(data.estimatedRevenue), icon: CircleDollarSign, subtitle: "Entradas confirmadas por su cuota" },
  ];

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {kpis.map((k) => <AdminMetric key={k.id} testId={`kpi-${k.id}`} title={k.title} value={k.value} icon={k.icon} subtitle={k.subtitle} />)}
      </div>

      {data.pendingVenues > 0 && (
        <AdminPanel className="flex flex-wrap items-center justify-between gap-3" aria-label="Pendientes">
          <div>
            <p className="text-body font-semibold text-night-text">
              {pluralizeEs(data.pendingVenues, "Hay 1 cancha esperando aprobación", `Hay ${data.pendingVenues} canchas esperando aprobación`)}
            </p>
            <p className="text-body text-night-muted">Aparecen en la app cuando las apruebas.</p>
          </div>
          <Button variant="secondary" onClick={() => setLocation(ADMIN_ROUTES.venues)}>Revisar canchas</Button>
        </AdminPanel>
      )}

      <AdminPanel className="space-y-4" aria-label="Partidos por ciudad">
        <NightHeading level={2}>Partidos por ciudad</NightHeading>
        <ul className="space-y-3">
          {data.byCity.map((c) => (
            <li key={c.city} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-body font-medium text-night-text">{c.city}</p>
                <p className="text-label text-night-muted">{c.matches} {pluralizeEs(c.matches, "partido")}, {c.players} {pluralizeEs(c.players, "jugador")}</p>
              </div>
              <div className="h-2 rounded-full bg-night-highest" role="presentation">
                <div className="h-2 rounded-full bg-pitch" style={{ width: `${(c.matches / maxMatches) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </AdminPanel>
    </div>
  );
}

// ───────────── Partidos ─────────────

const MATCH_FILTERS = [
  { id: "all", label: "Todos" },
  { id: "upcoming", label: "Próximos" },
  { id: "finished", label: "Terminados" },
  { id: "cancelled", label: "Cancelados" },
] as const;

function MatchStatusBadge({ m }: { m: AdminMatch }) {
  if (m.status === "cancelled") return <Badge size="sm" variant="danger">Cancelado</Badge>;
  if (m.status === "finished") return <Badge size="sm" variant="muted">Terminado</Badge>;
  if (m.status === "full") return <Badge size="sm" variant="info">Completo</Badge>;
  return <Badge size="sm" variant="success">Abierto</Badge>;
}

/** Enlace publico del partido (el de /play, no el del panel) para pegarlo en redes, WhatsApp o Telegram. */
function matchPublicLink(m: AdminMatch): string {
  // Siempre el dominio publico (no el del panel: localhost, un preview o www), con el override de cada entorno.
  return `${(import.meta.env.VITE_SITE_URL?.trim() || SITE_URL).replace(/\/+$/, "")}${PLAY_ROUTES.match(m)}`;
}
function copyMatchLink(m: AdminMatch) {
  const link = matchPublicLink(m);
  void copyWithToast(link, { title: "Enlace copiado", description: link, variant: "success" }, "No pudimos copiar el enlace");
}

function MatchesView() {
  const [filter, setFilter] = useState<(typeof MATCH_FILTERS)[number]["id"]>("upcoming");
  const [target, setTarget] = useState<AdminMatch | null>(null);
  const { data = [], isLoading, isError, isRefetching, refetch } = useAdminMatches();
  const { data: venues = [] } = useAdminVenues();
  const cancel = useAdminAction(cancelMatchRequest);
  const create = useAdminAction(createMatchRequest);
  const update = useAdminAction(updateMatchRequest);
  const remove = useAdminAction(deleteMatchRequest);
  // form: undefined = cerrado, null = partido nuevo, AdminMatch = editando.
  const [form, setForm] = useFormRoute<AdminMatch>(data);
  const [toDelete, setToDelete] = useState<AdminMatch | null>(null);
  const [query, setQuery] = useState("");

  const save = (input: AdminMatchInput) => {
    const { done, fail } = formNotices(input.title, () => setForm(undefined));
    if (form) update.mutate({ id: form.id, data: input }, { onSuccess: done("Partido actualizado"), onError: fail("No pudimos guardar el partido") });
    else create.mutate(input, { onSuccess: done("Partido creado"), onError: fail("No pudimos crear el partido") });
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    remove.mutate(toDelete.id, resultToasts("Partido eliminado", toDelete.title, "No pudimos eliminar el partido"));
  };

  const rows = useMemo(() => {
    const now = Date.now();
    const isUpcoming = (m: AdminMatch) => (m.status === "open" || m.status === "full") && new Date(m.startsAt).getTime() >= now;
    let list = data;
    if (filter === "upcoming") list = data.filter(isUpcoming).reverse();
    else if (filter === "finished") list = data.filter((m) => m.status === "finished");
    else if (filter === "cancelled") list = data.filter((m) => m.status === "cancelled");
    // Busqueda: por id (los 8 primeros caracteres que van en el enlace, o el id completo), titulo, cancha u organizador.
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => m.id.toLowerCase().startsWith(q) || [m.title, m.venue.name, m.venue.district, m.organizerName].some((t) => t.toLowerCase().includes(q)));
  }, [data, filter, query]);

  const confirmCancel = () => {
    if (!target) return;
    cancel.mutate(target.id, resultToasts("Partido cancelado", target.title, "No pudimos cancelar el partido"));
  };

  if (form !== undefined) {
    return (
      <MatchForm
        open={form !== undefined}
        match={form ?? null}
        venues={venues}
        saving={create.isPending || update.isPending}
        onClose={() => setForm(undefined)}
        onSubmit={save}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChipGroup ariaLabel="Filtrar partidos" options={MATCH_FILTERS} value={filter} onChange={setFilter} />
        <div className="relative w-full lg:ml-auto lg:w-80">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-icon-lg -translate-y-1/2 text-night-muted" aria-hidden />
          <Input shape="pill" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por id, título o cancha" aria-label="Buscar partidos" className="pl-11" data-testid="admin-match-search" />
        </div>
        <Button variant="primary" onClick={() => setForm(null)} data-testid="admin-match-new">Nuevo partido</Button>
      </div>
      <AdminTableState isLoading={isLoading} isError={isError} empty={rows.length === 0} columns={8} onRetry={() => refetch()} retrying={isRefetching}
        emptyTitle={query || filter !== "all" ? "No hay partidos con este filtro" : "Aún no hay partidos"}
        emptyAction={query || filter !== "all" ? <Button variant="secondary" onClick={() => { setQuery(""); setFilter("all"); }}>Ver todos</Button> : <Button variant="primary" onClick={() => setForm(null)}>Nuevo partido</Button>}>
        <AdminTable minWidth={960}>
          <AdminThead>
            <tr><AdminTh>Partido</AdminTh><AdminTh>Cancha</AdminTh><AdminTh>Anfitrión</AdminTh><AdminTh align="center">Entradas</AdminTh><AdminTh align="center">Vistas</AdminTh><AdminTh align="right">Cuota</AdminTh><AdminTh>Estado</AdminTh><AdminActionsTh /></tr>
          </AdminThead>
          <AdminTbody>
            {rows.map((m) => {
              const canCancel = m.status === "open" || m.status === "full";
              return (
                <AdminTr key={m.id} data-testid={`admin-match-${m.id}`} onOpen={() => setForm(m)}>
                  <AdminTd tone="primary">
                    {m.title}
                    <AdminSub>{dayLabel(m.startsAt)} {time12Label(m.startsAt)} {FORMAT_LABEL[m.format] ?? m.format}</AdminSub>
                    <AdminSub>ID {m.id.slice(0, 8)}</AdminSub>
                    <AdminSub><a href={matchPublicLink(m)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="block max-w-60 truncate underline-offset-2 hover:underline" title="Abrir el enlace público del partido">{matchPublicLink(m).replace(/^https?:\/\//, "")}</a></AdminSub>
                  </AdminTd>
                  <AdminTd tone="secondary">{m.venue.name}<AdminSub>{m.venue.district}, {m.venue.city}</AdminSub></AdminTd>
                  <AdminTd tone="secondary">{m.organizerName}</AdminTd>
                  <AdminTd align="center" tone="secondary">
                    {m.confirmedCount}/{m.maxPlayers}
                    {m.waitlistCount > 0 && <AdminSub>+{m.waitlistCount} {pluralizeEs(m.waitlistCount, "suplente")}</AdminSub>}
                  </AdminTd>
                  <AdminTd align="center" tone="secondary">{m.viewCount}</AdminTd>
                  <AdminTd align="right" tone="secondary">{priceLabel(m.pricePerPlayer)}</AdminTd>
                  <AdminTd><MatchStatusBadge m={m} /></AdminTd>
                  <AdminActionsTd>
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" size="xs" onClick={() => copyMatchLink(m)} data-testid={`admin-match-link-${m.id}`}>Copiar enlace</Button>
                      <Button variant="secondary" size="xs" onClick={() => setForm(m)}>Editar</Button>
                      {canCancel && <Button variant="secondary" size="xs" onClick={() => setTarget(m)}>Cancelar</Button>}
                      <Button variant="danger-outline" size="xs" onClick={() => setToDelete(m)}>Eliminar</Button>
                    </div>
                  </AdminActionsTd>
                </AdminTr>
              );
            })}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
      <AdminConfirm
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="¿Cancelar este partido?"
        description={target ? `${target.title}. ${target.confirmedCount === 0 ? "No hay jugadores inscritos." : pluralizeEs(target.confirmedCount, "El jugador inscrito lo verá cancelado.", `Los ${target.confirmedCount} jugadores inscritos lo verán cancelado.`)}` : undefined}
        confirmLabel="Cancelar partido"
        cancelLabel="Volver"
        destructive
        onConfirm={confirmCancel}
      />
      <AdminConfirm
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="¿Eliminar este partido?"
        description={toDelete ? `${toDelete.title}. Se borra para siempre, con sus ${toDelete.confirmedCount + toDelete.waitlistCount} ${pluralizeEs(toDelete.confirmedCount + toDelete.waitlistCount, "jugador", "jugadores")} y el chat. Si solo quieres avisar a los inscritos, usa Cancelar.` : undefined}
        confirmLabel="Eliminar partido"
        cancelLabel="Volver"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  );
}

// ───────────── Canchas ─────────────

function VenuesView() {
  const { data = [], isLoading, isError, isRefetching, refetch } = useAdminVenues();
  const toggle = useAdminAction(setVenueActiveRequest);
  const create = useAdminAction(createVenueRequest);
  const update = useAdminAction(updateVenueRequest);
  const remove = useAdminAction(deleteVenueRequest);
  // form: undefined = cerrado, null = cancha nueva, AdminVenue = editando.
  const [form, setForm] = useFormRoute<AdminVenue>(data);
  const [toDelete, setToDelete] = useState<AdminVenue | null>(null);

  const setActive = (v: AdminVenue, isActive: boolean) =>
    toggle.mutate({ id: v.id, isActive }, resultToasts(isActive ? "Cancha aprobada" : "Cancha desactivada", v.name, "No pudimos actualizar la cancha", isActive ? "success" : undefined));

  const save = (input: AdminVenueInput) => {
    const { done, fail } = formNotices(input.name, () => setForm(undefined));
    if (form) update.mutate({ id: form.id, data: input }, { onSuccess: done("Cancha actualizada"), onError: fail("No pudimos guardar la cancha") });
    else create.mutate(input, { onSuccess: done("Cancha creada"), onError: fail("No pudimos crear la cancha") });
  };

  if (form !== undefined) {
    return (
      <AdminVenueForm
        open={form !== undefined} venue={form ?? null} saving={create.isPending || update.isPending} onClose={() => setForm(undefined)} onSubmit={save}
        onToggleActive={form ? () => { setActive(form, !form.isActive); setForm(undefined); } : undefined}
        onDelete={form ? () => { setToDelete(form); setForm(undefined); } : undefined}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="flex justify-end"><Button variant="primary" onClick={() => setForm(null)} data-testid="admin-venue-new">Nueva cancha</Button></div>
      <AdminTableState isLoading={isLoading} isError={isError} empty={data.length === 0} columns={7} onRetry={() => refetch()} retrying={isRefetching}
        emptyTitle="Aún no hay canchas" emptyAction={<Button variant="primary" onClick={() => setForm(null)}>Nueva cancha</Button>}>
        <AdminTable minWidth={960}>
          <AdminThead>
            <tr><AdminTh>Cancha</AdminTh><AdminTh>Ubicación</AdminTh><AdminTh>Superficie</AdminTh><AdminTh align="right">Por hora</AdminTh><AdminTh align="center">Partidos</AdminTh><AdminTh>Estado</AdminTh><AdminActionsTh /></tr>
          </AdminThead>
          <AdminTbody>
            {data.map((v) => (
              <AdminTr key={v.id} data-testid={`admin-venue-${v.id}`} onOpen={() => setForm(v)}>
                <AdminTd tone="primary">{v.name}{venueAddressText(v) && <AdminSub>{venueAddressText(v)}</AdminSub>}</AdminTd>
                <AdminTd tone="secondary">{v.district}<AdminSub>{v.city}</AdminSub></AdminTd>
                <AdminTd tone="secondary">{SURFACE_LABEL[v.surface] ?? v.surface}</AdminTd>
                <AdminTd align="right" tone="secondary">{v.pricePerHour ? priceLabel(v.pricePerHour) : "—"}</AdminTd>
                <AdminTd align="center" tone="secondary">{v.matchCount}</AdminTd>
                <AdminTd>{v.isActive ? <Badge size="sm" variant="success">Activa</Badge> : <Badge size="sm" variant="info">En revisión</Badge>}</AdminTd>
                <AdminActionsTd>
                  <Button variant="secondary" size="xs" onClick={() => setForm(v)}>Editar</Button>
                  {v.isActive
                    ? <Button variant="secondary" size="xs" onClick={() => setActive(v, false)}>Desactivar</Button>
                    : <Button variant="primary" size="xs" onClick={() => setActive(v, true)}>Aprobar</Button>}
                  <Button variant="danger-outline" size="xs" onClick={() => setToDelete(v)}>Eliminar</Button>
                </AdminActionsTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
      <AdminConfirm
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="¿Eliminar esta cancha?"
        description={toDelete ? (toDelete.matchCount > 0
          ? `${toDelete.name} tiene ${toDelete.matchCount} ${pluralizeEs(toDelete.matchCount, "partido")}: no se puede eliminar. Elimina esos partidos primero o desactívala.`
          : `${toDelete.name}. Se borra para siempre.`) : undefined}
        confirmLabel="Eliminar cancha"
        destructive
        onConfirm={() => toDelete && remove.mutate(toDelete.id, {
          onSuccess: () => toast({ title: "Cancha eliminada", description: toDelete.name }),
          onError: (e) => toast({ variant: "destructive", title: "No pudimos eliminar la cancha", description: errorText(e) }),
        })}
      />
    </div>
  );
}

// ───────────── Jugadores ─────────────

type UserScope = "players" | "hosts" | "goalkeepers";

/** Cada cuenta sale en UNA sola lista: anfitrion (perfil de host activo), si no guardameta (posicion de su perfil), si no jugador. */
const scopeOf = (p: AdminPlayer): UserScope => (p.isHost ? "hosts" : isGoalkeeper(p.position) ? "goalkeepers" : "players");

const USER_NOUN: Record<UserScope, { one: string; title: string; empty: string }> = {
  players: { one: "jugador", title: "Jugador", empty: "Aún no hay jugadores" },
  hosts: { one: "anfitrión", title: "Anfitrión", empty: "Aún no hay anfitriones" },
  goalkeepers: { one: "guardameta", title: "Guardameta", empty: "Aún no hay guardametas" },
};

function PlayersView({ scope = "players" }: { scope?: UserScope }) {
  const { data: all = [], isLoading, isError, isRefetching, refetch } = useAdminPlayers();
  const noun = USER_NOUN[scope];
  const data = all.filter((p) => scopeOf(p) === scope);
  // Solo los anfitriones organizan pichangas.
  const showOrganized = scope === "hosts";
  const setHost = useAdminAction(setPlayerHostRequest);
  const toggleHost = (p: AdminPlayer) =>
    setHost.mutate({ id: p.id, isHost: !p.isHost }, {
      onSuccess: () => toast({ title: p.isHost ? "Ya no es anfitrión" : "Ahora es anfitrión", description: p.name, variant: p.isHost ? undefined : "success" }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos actualizar al anfitrión", description: errorText(e) }),
    });
  const [target, setTarget] = useState<AdminPlayer | null>(null);
  const setStatus = useAdminAction(setPlayerStatusRequest);
  const create = useAdminAction(createPlayerRequest);
  const update = useAdminAction(updatePlayerRequest);
  const remove = useAdminAction(deletePlayerRequest);
  // form: undefined = cerrado, null = cuenta nueva, AdminPlayer = ficha.
  const [form, setForm] = useFormRoute<AdminPlayer>(all);
  const [toDelete, setToDelete] = useState<AdminPlayer | null>(null);

  // "Ver como": el servidor cambia la sesion a este usuario en solo lectura (30 min, queda en la auditoria). Solo el super admin.
  const [viewing, setViewing] = useState<string | null>(null);
  const viewAs = (p: AdminPlayer) => {
    setViewing(p.id);
    startImpersonation(p.id).catch((e) => {
      setViewing(null);
      toast({ variant: "destructive", title: `No pudimos entrar como este ${noun.one}`, description: errorText(e) });
    });
  };

  const apply = (p: AdminPlayer, status: AdminSettableStatus) =>
    setStatus.mutate({ id: p.id, status }, resultToasts(status === "suspended" ? "Cuenta suspendida" : "Cuenta reactivada", p.name, "No pudimos actualizar la cuenta"));

  const save = (input: AdminPlayerInput) => {
    const { done, fail } = formNotices(input.name, () => setForm(undefined));
    if (form) update.mutate({ id: form.id, data: input }, { onSuccess: done("Cambios guardados"), onError: fail("No pudimos guardar los cambios") });
    else create.mutate(input, { onSuccess: done("Cuenta creada"), onError: fail("No pudimos crear la cuenta") });
  };

  const confirms = (
    <>
      <AdminConfirm
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title={`¿Suspender a este ${noun.one}?`}
        description={target ? `${target.name} no podrá inscribirse a partidos hasta que lo reactives.` : undefined}
        confirmLabel="Suspender"
        destructive
        onConfirm={() => target && apply(target, "suspended")}
      />
      <AdminConfirm
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`¿Eliminar a este ${noun.one}?`}
        description={toDelete ? `${toDelete.name}. Se borra la cuenta para siempre, con sus inscripciones y los partidos que organizó. Si solo quieres bloquearlo, usa Suspender.` : undefined}
        confirmLabel={`Eliminar ${noun.one}`}
        destructive
        onConfirm={() => toDelete && remove.mutate(toDelete.id, {
          onSuccess: () => { toast({ title: "Cuenta eliminada", description: toDelete.name }); setForm(undefined); },
          onError: (e) => toast({ variant: "destructive", title: "No pudimos eliminar la cuenta", description: errorText(e) }),
        })}
      />
    </>
  );

  if (form !== undefined) {
    // Las acciones de la cuenta viven en la ficha. En la de un anfitrion el perfil se desactiva con su propio selector.
    const actions = form && (
      <>
        <Button variant="secondary" onClick={() => viewAs(form)} isLoading={viewing === form.id} title="Ver la app como este usuario (solo lectura)">{viewing === form.id ? "Entrando…" : "Ver como"}</Button>
        {scope !== "hosts" && <Button variant="secondary" disabled={setHost.isPending} onClick={() => toggleHost(form)}>{form.isHost ? "Quitar anfitrión" : "Hacer anfitrión"}</Button>}
        {form.status === "suspended"
          ? <Button variant="primary" onClick={() => apply(form, "active")}>Reactivar</Button>
          : <Button variant="secondary" onClick={() => setTarget(form)}>Suspender</Button>}
        <Button variant="danger-outline" onClick={() => setToDelete(form)}>Eliminar</Button>
      </>
    );
    return (
      <>
        <AdminPlayerForm open kind={scope === "hosts" ? "host" : scope === "goalkeepers" ? "goalkeeper" : "player"} player={form} saving={create.isPending || update.isPending} onClose={() => setForm(undefined)} onSubmit={save} actions={actions} />
        {confirms}
      </>
    );
  }

  const newButton = <Button variant="primary" onClick={() => setForm(null)} data-testid="admin-player-new">Nuevo {noun.one}</Button>;

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="flex justify-end">{newButton}</div>
      <AdminTableState isLoading={isLoading} isError={isError} empty={data.length === 0} columns={showOrganized ? 6 : 5} onRetry={() => refetch()} retrying={isRefetching}
        emptyTitle={noun.empty}>
        <AdminTable minWidth={640}>
          <AdminThead>
            <tr><AdminTh>{noun.title}</AdminTh><AdminTh align="center">Inscrito en</AdminTh>{showOrganized && <AdminTh align="center">Organizó</AdminTh>}<AdminTh>Creado</AdminTh><AdminTh>Última vez</AdminTh><AdminTh>Estado</AdminTh></tr>
          </AdminThead>
          <AdminTbody>
            {data.map((p) => (
              <AdminTr key={p.id} data-testid={`admin-player-${p.id}`} onOpen={() => setForm(p)}>
                <AdminTd tone="primary">
                  <span className="inline-flex items-center gap-2"><UserAvatar name={p.name} avatar={p.avatar} size="sm" />{p.name}{isGoalkeeper(p.position) && <GoalkeeperIcon />}</span>
                  <AdminSub>{p.email}</AdminSub>
                </AdminTd>
                <AdminTd align="center" tone="secondary">{p.joined}</AdminTd>
                {showOrganized && <AdminTd align="center" tone="secondary">{p.organized}</AdminTd>}
                <AdminTd tone="secondary">{p.createdAt ? fmtDateShort(p.createdAt, LIMA_TZ) : "—"}</AdminTd>
                <AdminTd tone="secondary">{p.lastSeen ? getTimeAgo(p.lastSeen) : "Nunca"}</AdminTd>
                <AdminTd>{p.status === "suspended" ? <Badge size="sm" variant="danger">Suspendido</Badge> : <Badge size="sm" variant="success">Activo</Badge>}</AdminTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
      {confirms}
    </div>
  );
}

// ───────────── Pagina ─────────────

const SECTIONS = {
  overview: { title: "Panel", subtitle: "Resumen de la plataforma.", View: OverviewView },
  matches: { title: "Partidos", subtitle: "Todos los partidos convocados.", View: MatchesView },
  payments: { title: "Pagos", subtitle: "Comprobantes de pago manual: aprueba o rechaza cada transferencia.", View: () => <AdminPaymentsView /> },
  accounts: { title: "Cuentas de pago", subtitle: "Números de cuenta o celular donde los jugadores transfieren el pago manual.", View: () => <AdminAccountsView /> },
  venues: { title: "Canchas", subtitle: "Crea, edita y aprueba las canchas donde se juegan los partidos.", View: VenuesView },
  players: { title: "Jugadores", subtitle: "Crea, edita y administra las cuentas de los jugadores.", View: () => <PlayersView /> },
  goalkeepers: { title: "Guardametas", subtitle: "Jugadores que juegan de guardameta: llevan guantes junto a su nombre en las plantillas.", View: () => <PlayersView scope="goalkeepers" /> },
  hosts: { title: "Anfitriones", subtitle: "Jugadores con perfil de anfitrión: pueden crear y organizar partidos.", View: () => <PlayersView scope="hosts" /> },
  admins: { title: "Administradores", subtitle: "Cuentas con acceso al panel de administración.", View: () => <AdminAdminsView /> },
  rules: { title: "Reglas", subtitle: "Las reglas del encuentro que ven los jugadores en cada partido y en su entrada.", View: () => <AdminRulesView /> },
  geo: { title: "Geografía", subtitle: "Activa las regiones, provincias y distritos del Perú donde opera la app.", View: () => <AdminGeoView /> },
  filters: { title: "Filtros", subtitle: "Elige qué opciones de filtro ven los jugadores en el feed.", View: () => <AdminFiltersView /> },
} as const;
type SectionId = keyof typeof SECTIONS;

export default function AdminPlayPage() {
  const [location, setLocation] = useLocation();
  // La sesion guardada en IndexedDB puede ser de otra cuenta (p. ej. la de "Ver como"): se confirma con el servidor
  // antes de expulsar, si no una recarga mandaba al admin a /play con la copia vieja.
  const { data: user, isLoading, isFetchedAfterMount } = useQuery<{ id: string; userType?: string } | null>({ queryKey: CURRENT_USER_KEY, refetchOnMount: "always" });
  const isAdmin = user?.userType === "admin";
  // Comprobantes por revisar: contador junto a "Pagos" (se actualiza solo cada SLOW_POLL_MS y al aprobar o rechazar).
  const { data: receipts } = useAdminReceipts(isAdmin);
  const pendingReceipts = receipts?.filter((r) => r.status === "pending").length ?? 0;

  useEffect(() => {
    if (isLoading || !isFetchedAfterMount) return;
    if (!user) setLocation(ROUTES.login, { replace: true });
    else if (!isAdmin) setLocation(PLAY_ROUTES.feed, { replace: true });
  }, [isLoading, isFetchedAfterMount, user, isAdmin, setLocation]);

  if (isLoading || !isAdmin) return <PageLoader />;

  const seg = location.split("/")[2] as SectionId | undefined;
  const active: SectionId = seg && seg in SECTIONS ? seg : "overview";
  const { title, subtitle, View } = SECTIONS[active];

  return (
    <PlayerShell active={active} items={NAV.map((i) => (i.id === "payments" ? { ...i, count: pendingReceipts } : i))} brand="Administración" accountActions={ACCOUNT_ACTIONS} mobileSidebar>
      <ListScreen className="flex flex-1 flex-col">
        <AdminHeader title={title} subtitle={subtitle} />
        <div className="flex flex-1 flex-col"><View /></div>
      </ListScreen>
    </PlayerShell>
  );
}

import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { CalendarPlus, UserCog } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AdminField, AdminFormDialog, AdminTextarea } from "@/components/pichangas/admin-ui";
import { MatchCard } from "@/components/pichangas/match-card";
import { NightTabs } from "@/components/pichangas/night-controls";
import { NightEmpty, NightHeading, PitchButton } from "@/components/pichangas/night-ui";
import { LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { surfaceClass } from "@/components/pichangas/surface";
import { pluralizeEs } from "@/lib/pluralize";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { PLAY_ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { hasEnded, hasStarted, priceLabel, useHostDashboard, usePlayerProfile, useUpdateMatchDescription, type HostMatch } from "@/lib/pichangas";

const refreshMatches = () => {
  void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/matches") });
  void queryClient.invalidateQueries({ queryKey: ["/api/host/dashboard"] });
};

const TABS = [
  { id: "upcoming", label: "Próximos" },
  { id: "live", label: "En juego" },
  { id: "played", label: "Jugados" },
  { id: "cancelled", label: "Cancelados" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={cn(surfaceClass(), "p-card-pad")}>
      <p className="text-caption font-bold text-night-text">{label}</p>
      <p className="mt-1 text-heading font-bold text-night-text">{value}</p>
      {hint && <p className="text-caption text-night-muted">{hint}</p>}
    </div>
  );
}

// Inicio del anfitrion: sus partidos con inscritos, entradas pagadas / por pagar y lo cobrado. Sin el perfil de anfitrion no hay panel.
export function HostView() {
  const [, setLocation] = useLocation();
  const { data: profile, isLoading: loadingProfile, isError: profileError, refetch: refetchProfile } = usePlayerProfile();
  const { data, isLoading, isError, refetch } = useHostDashboard(!!profile?.isHost);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [toCancel, setToCancel] = useState<HostMatch | null>(null);
  const [editing, setEditing] = useState<HostMatch | null>(null);
  const [draft, setDraft] = useState("");

  const cancel = useMutation({
    mutationFn: async (id: string) => (await apiRequest("POST", `/api/matches/${id}/cancel`)).json(),
    onSuccess: () => { refreshMatches(); toast({ title: "Partido cancelado", variant: "success" }); },
    onError: (e) => toast({ variant: "destructive", title: "No pudimos cancelar", description: e instanceof Error ? e.message : undefined }),
  });

  // Descripcion del partido: se muestra en el detalle como "Descripción"; el anfitrion la cambia cuando quiera.
  const updateDescription = useUpdateMatchDescription();
  const openDescription = (m: HostMatch) => { setEditing(m); setDraft(m.description ?? ""); };
  const saveDescription = () => {
    if (!editing) return;
    updateDescription.mutate({ id: editing.id, description: draft }, {
      onSuccess: () => { refreshMatches(); setEditing(null); toast({ title: "Descripción guardada", variant: "success" }); },
      onError: (e) => toast({ variant: "destructive", title: "No pudimos guardar la descripción", description: e instanceof Error ? e.message : undefined }),
    });
  };

  const lists = useMemo(() => {
    const all = data?.matches ?? [];
    // Proximos: aun no empezaron. En juego: ya empezaron y no terminaron (no admiten inscripciones). Jugados: terminaron.
    const active = all.filter((m) => m.status !== "cancelled");
    const upcoming = active.filter((m) => !hasStarted(m)).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    const live = active.filter((m) => hasStarted(m) && !hasEnded(m));
    const played = active.filter((m) => hasEnded(m));
    const cancelled = all.filter((m) => m.status === "cancelled");
    return { upcoming, live, played, cancelled };
  }, [data]);

  if (loadingProfile) return <div className="px-page-h py-4 lg:px-0 lg:py-6" aria-busy="true"><NightSkeleton className="h-40 w-full" /></div>;
  if (profileError) return <div className="px-page-h py-4 lg:px-0 lg:py-6"><LoadError title="No pudimos cargar tu perfil" onRetry={() => refetchProfile()} /></div>;

  if (!profile?.isHost) {
    return (
      <div className="space-y-section-gap px-page-h py-4 lg:px-0 lg:py-6">
        <NightHeading>Mis partidos</NightHeading>
        <NightEmpty
          icon={<UserCog className="size-icon-empty" />}
          title="Tu perfil de anfitrión no está activo"
          description="El administrador activa el perfil de anfitrión. Con él puedes crear y organizar partidos."
          action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.feed)}>Explorar pichangas</PitchButton>}
        />
      </div>
    );
  }

  // La descripcion se edita en una pagina (no en un modal): reemplaza a la lista mientras esta abierta.
  if (editing) {
    return (
      <AdminFormDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Descripción del partido"
        testId="host-description-form"
        onCancel={() => setEditing(null)}
        onSubmit={saveDescription}
        submitLabel={updateDescription.isPending ? "Guardando…" : "Guardar"}
        submitDisabled={updateDescription.isPending}
      >
        <AdminField label="Descripción (opcional)" htmlFor="host-description" hint="Se muestra como «Descripción» en el detalle. Ejemplo: lleva tu camiseta, hay estacionamiento.">
          <AdminTextarea id="host-description" rows={10} maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </AdminField>
      </AdminFormDialog>
    );
  }

  const stats = data?.stats;
  const shown = lists[tab];
  return (
    <div className="space-y-section-gap px-page-h py-4 lg:px-0 lg:py-6">
      <div className="flex items-center justify-between gap-3">
        <NightHeading>Mis partidos</NightHeading>
        <PitchButton onClick={() => setLocation(PLAY_ROUTES.hostNew)} data-testid="host-new-match">
          <CalendarPlus className="size-icon-md" aria-hidden />
          Crear partido
        </PitchButton>
      </div>

      <section aria-label="Resumen" className="grid grid-cols-2 gap-grid-gap lg:grid-cols-4" data-testid="host-stats">
        <StatTile label="Próximos" value={stats ? String(stats.upcoming) : "–"} hint={stats ? `${stats.live} en juego · ${stats.played} jugados` : undefined} />
        <StatTile label="Jugadores" value={stats ? String(stats.players) : "–"} hint="distintos que se inscribieron" />
        <StatTile label="Entradas pagadas" value={stats ? String(stats.seatsPaid) : "–"} hint={stats ? `ocupación media ${stats.occupancy}%` : undefined} />
        <StatTile label="Cobrado" value={stats ? priceLabel(stats.revenue) : "–"} hint="entradas pagadas × cuota" />
      </section>

      <NightTabs ariaLabel="Mis partidos" tabs={TABS.map((t) => ({ ...t, count: lists[t.id].length }))} value={tab} onChange={setTab} />

      {isLoading ? (
        <NightSkeleton className="h-64 w-full" />
      ) : isError ? (
        <LoadError title="No pudimos cargar tus partidos" onRetry={() => refetch()} />
      ) : shown.length === 0 ? (
        <NightEmpty
          icon={<CalendarPlus className="size-icon-empty" />}
          title={tab === "upcoming" ? "No tienes partidos próximos" : tab === "live" ? "No hay partidos en juego ahora" : tab === "played" ? "Todavía no jugaste partidos" : "No cancelaste ningún partido"}
          description={tab === "upcoming" ? "Crea tu primer partido: elige la cancha, el día, las entradas y la cuota." : undefined}
          action={tab === "upcoming" ? <PitchButton onClick={() => setLocation(PLAY_ROUTES.hostNew)}>Crear partido</PitchButton> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-grid-gap lg:grid-cols-2">
          {shown.map((m) => (
            <div key={m.id} className="space-y-2" data-testid={`host-match-${m.id}`}>
              <MatchCard match={m} onOpen={(id) => setLocation(PLAY_ROUTES.match(id))} />
              <p className="px-1 text-label text-night-muted">
                <span className="font-bold text-night-text">{m.paidSeats}</span> {pluralizeEs(m.paidSeats, "pagada")} ·{" "}
                <span className="font-bold text-night-text">{m.unpaidSeats}</span> por pagar
                {m.waitlistSeats > 0 && <> · <span className="font-bold text-night-text">{m.waitlistSeats}</span> {pluralizeEs(m.waitlistSeats, "suplente")}</>} ·{" "}
                <span className="font-bold text-night-text">{priceLabel(m.revenue)}</span> cobrado
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <PitchButton variant="secondary" className="h-10 px-4 text-label" onClick={() => setLocation(PLAY_ROUTES.match(m))}>Ver plantilla</PitchButton>
                <PitchButton variant="secondary" className="h-10 px-4 text-label" onClick={() => openDescription(m)}>
                  {m.description ? "Editar descripción" : "Agregar descripción"}
                </PitchButton>
                {tab === "upcoming" && <PitchButton variant="danger" className="h-10 px-4 text-label" onClick={() => setToCancel(m)}>Cancelar partido</PitchButton>}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!toCancel}
        onOpenChange={(o) => !o && setToCancel(null)}
        title="¿Cancelar este partido?"
        description={toCancel ? `${toCancel.title}. Los jugadores inscritos lo verán cancelado.` : undefined}
        confirmLabel="Sí, cancelar partido"
        destructive
        onConfirm={() => toCancel && cancel.mutate(toCancel.id)}
      />
    </div>
  );
}

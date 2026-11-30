import { useLocation } from "wouter";
import { UserCog } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { MatchFormPage } from "@/components/pichangas/match-form";
import { NightBackLink } from "@/components/pichangas/night-controls";
import { LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { NightEmpty, NightHeading, PAGE_NARROW, PitchButton } from "@/components/pichangas/night-ui";
import { cn } from "@/lib/utils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { PLAY_ROUTES } from "@/lib/routes";
import { usePlayerProfile, useVenues } from "@/lib/pichangas";
import type { AdminMatchInput } from "@/lib/admin-pichangas";

// Pagina para crear un partido (host). Si el usuario no es host se le lleva a su perfil para activarlo.
export function HostMatchPage() {
  const [, setLocation] = useLocation();
  const { data: profile, isLoading, isError: profileError, refetch: refetchProfile } = usePlayerProfile();
  const { data: venues = [], isLoading: loadingVenues, isError: venuesError, refetch: refetchVenues } = useVenues();
  const back = () => setLocation(PLAY_ROUTES.host);

  const create = useMutation({
    mutationFn: async (data: AdminMatchInput) => (await apiRequest("POST", "/api/matches", data)).json(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/matches") });
      toast({ title: "Partido creado", variant: "success" });
      back();
    },
    onError: (e) => toast({ variant: "destructive", title: "No pudimos crear el partido", description: e instanceof Error ? e.message : undefined }),
  });

  const wrap = "space-y-section-gap px-page-h py-4 lg:px-0 lg:py-6";
  const header = (
    <div className="space-y-2">
      <NightBackLink label="Volver a mis partidos" onClick={back} />
      <NightHeading>Nuevo partido</NightHeading>
    </div>
  );

  if (!isLoading && !profileError && !profile?.isHost) {
    return (
      <div className={cn(PAGE_NARROW, wrap)}>
        {header}
        <NightEmpty
          icon={<UserCog className="size-icon-empty" />}
          title="Tu perfil de anfitrión no está activo"
          description="El administrador activa el perfil de anfitrión. Con él puedes crear partidos."
          action={<PitchButton onClick={() => setLocation(PLAY_ROUTES.profile)}>Ir a mi perfil</PitchButton>}
        />
      </div>
    );
  }

  return (
    <div className={cn(PAGE_NARROW, wrap)}>
      {header}
      {isLoading || loadingVenues ? (
        <div className="space-y-field-gap" aria-busy="true">
          <NightSkeleton className="h-field w-full" />
          <NightSkeleton className="h-field w-full" />
          <NightSkeleton className="h-field w-full" />
        </div>
      ) : profileError || venuesError ? (
        <LoadError title="No pudimos cargar el formulario" onRetry={() => { void refetchProfile(); void refetchVenues(); }} />
      ) : (
        <MatchFormPage
          venues={venues.map((v) => ({ ...v, isActive: true }))}
          saving={create.isPending}
          submitLabel="Crear partido"
          onCancel={back}
          onSubmit={(data) => create.mutate(data)}
        />
      )}
    </div>
  );
}

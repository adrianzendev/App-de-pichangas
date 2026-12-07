import { useState } from "react";
import { AdminConfirm } from "@/components/pichangas/admin-ui";
import { RING } from "@/components/pichangas/night-controls";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/user-avatar";
import { toast } from "@/hooks/use-toast";
import { removeMatchPlayerRequest, reviewReceiptRequest, useAdminAction, useAdminMatchPlayers, type AdminMatchPlayer } from "@/lib/admin-pichangas";
import { errorText } from "@/lib/mutation-toasts";
import { HOLD_MINUTES } from "@/lib/pichangas";
import { pluralizeEs } from "@/lib/pluralize";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const statusBadge = (p: AdminMatchPlayer) => p.status === "waitlist" ? <Badge variant="neutral">Suplente</Badge>
  : p.receiptStatus === "pending" ? <Badge variant="outline">En verificación</Badge>
  : p.paid ? <Badge variant="success">Inscrito</Badge>
  : p.receiptStatus === "rejected" ? <Badge variant="outline" className="border-error text-error-fg">Pago rechazado</Badge>
  : <Badge variant="outline">Reservado</Badge>;

/** Un puesto por acompañante: su nombre, o null si el jugador aun no lo nombró. */
function guestList(p: AdminMatchPlayer): (string | null)[] {
  const named = (p.guestNames ?? []).map((n) => n.trim()).filter(Boolean).slice(0, p.guests);
  return [...named, ...Array<null>(p.guests - named.length).fill(null)];
}

/** Inscritos de un partido en el panel: estado, acompañantes y acciones del admin (revisar el pago y quitar). */
export function AdminMatchRoster({ matchId }: { matchId: string }) {
  const { data: players = [], isLoading, isError, refetch } = useAdminMatchPlayers(matchId);
  const review = useAdminAction(reviewReceiptRequest);
  const remove = useAdminAction(removeMatchPlayerRequest);
  const [toReject, setToReject] = useState<AdminMatchPlayer | null>(null);
  const [toRemove, setToRemove] = useState<AdminMatchPlayer | null>(null);
  const busy = review.isPending || remove.isPending;

  const confirmed = players.filter((p) => p.status === "confirmed");
  const waitlist = players.filter((p) => p.status === "waitlist");
  const seats = confirmed.reduce((n, p) => n + 1 + p.guests, 0);

  const runReview = (p: AdminMatchPlayer, action: "approve" | "reject") =>
    review.mutate({ id: p.id, action }, {
      onSuccess: () => toast({ title: action === "approve" ? "Pago aprobado" : "Pago rechazado", description: p.name, variant: action === "approve" ? "success" : undefined }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos actualizar el pago", description: errorText(e) }),
    });

  const runRemove = (p: AdminMatchPlayer) =>
    remove.mutate({ matchId, userId: p.userId }, {
      onSuccess: () => toast({ title: "Jugador quitado del partido", description: p.name }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos quitar al jugador", description: errorText(e) }),
    });

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-card-pad" aria-label="Inscritos" data-testid="match-roster">
      <h3 className="text-body font-semibold">
        Inscritos{!isLoading && !isError ? ` (${seats} ${pluralizeEs(seats, "entrada")})` : ""}
      </h3>
      {isLoading ? <p className="text-label text-night-muted">Cargando…</p>
        : isError ? (
          <div className="flex items-center gap-3">
            <p className="text-label text-night-muted">No se pudieron cargar los inscritos.</p>
            <Button variant="secondary" size="xs" onClick={() => refetch()}>Reintentar</Button>
          </div>
        )
        : players.length === 0 ? <p className="text-label text-night-muted">Todavía no hay jugadores inscritos.</p>
        : (
          <ul className="space-y-4">
            {[...confirmed, ...waitlist].map((p) => (
              <li key={p.id} className="space-y-2" data-testid={`roster-player-${p.userId}`}>
                <div className="flex items-start gap-3">
                  <UserAvatar name={p.name} avatar={p.avatar || undefined} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body">{p.name}</p>
                    {p.guests > 0 && (
                      <p className="text-caption text-night-muted">+{p.guests} {pluralizeEs(p.guests, "acompañante")}</p>
                    )}
                  </div>
                  {statusBadge(p)}
                </div>
                {p.guests > 0 && (
                  <ul className="space-y-2 pl-11" aria-label={`Acompañantes de ${p.name}`}>
                    {guestList(p).map((g, i) => (
                      <li key={i} className="flex items-center gap-3">
                        <UserAvatar name={g ?? "?"} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-body">{g ?? <span className="text-night-muted">Sin nombre</span>}</span>
                        <span className="text-caption text-night-muted">Acompañante</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center gap-2 pl-11">
                  {p.receiptStatus === "pending" && (
                    <>
                      {p.receiptUrl && (
                        <a href={p.receiptUrl} target="_blank" rel="noreferrer" className={cn("rounded-sm text-caption font-bold text-night-text underline", RING)}>
                          Ver comprobante
                        </a>
                      )}
                      <Button variant="primary" size="xs" disabled={busy} onClick={() => runReview(p, "approve")} aria-label={`Aprobar pago de ${p.name}`}>Aprobar pago</Button>
                      <Button variant="danger-outline" size="xs" disabled={busy} onClick={() => setToReject(p)} aria-label={`Rechazar pago de ${p.name}`}>Rechazar</Button>
                    </>
                  )}
                  <Button variant="danger-outline" size="xs" disabled={busy} onClick={() => setToRemove(p)} aria-label={`Quitar a ${p.name} del partido`}>Quitar</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      <AdminConfirm
        open={!!toReject}
        onOpenChange={(o) => !o && setToReject(null)}
        title="¿Rechazar este comprobante?"
        description={toReject ? `${toReject.name} tendrá ${HOLD_MINUTES} minutos para enviar otro; si no, la entrada se libera.` : undefined}
        confirmLabel="Rechazar"
        destructive
        onConfirm={() => toReject && runReview(toReject, "reject")}
      />
      <AdminConfirm
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        title="¿Quitar a este jugador del partido?"
        description={toRemove
          ? `${toRemove.name}${toRemove.guests > 0 ? ` (+${toRemove.guests} ${pluralizeEs(toRemove.guests, "acompañante")})` : ""} sale del partido y sus cupos pasan a los suplentes. Si ya pagó, la devolución se coordina aparte.`
          : undefined}
        confirmLabel="Quitar"
        destructive
        onConfirm={() => toRemove && runRemove(toRemove)}
      />
    </section>
  );
}

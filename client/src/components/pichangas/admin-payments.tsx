import { useState } from "react";
import { Link } from "wouter";
import {
  AdminActionsTd, AdminActionsTh, AdminBadge, AdminButton, AdminConfirm, AdminPills, AdminSub,
  AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr,
} from "@/components/pichangas/admin-ui";
import { toast } from "@/hooks/use-toast";
import { reviewReceiptRequest, useAdminAction, useAdminReceipts, type AdminReceipt } from "@/lib/admin-pichangas";
import { dayLabel, priceLabel, timeLabel } from "@/lib/pichangas";
import { ADMIN_ROUTES } from "@/lib/routes";

type Filter = "pending" | "all";
const FILTERS = [{ id: "pending", label: "Por revisar" }, { id: "all", label: "Todos" }] as const;

const STATUS: Record<AdminReceipt["status"], { label: string; tone: "info" | "success" | "danger" }> = {
  pending: { label: "Por revisar", tone: "info" },
  approved: { label: "Aprobado", tone: "success" },
  rejected: { label: "Rechazado", tone: "danger" },
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : undefined);

/** Pagos manuales: comprobantes que enviaron los jugadores. Aprobar confirma el cupo; rechazar le da 10 min para reenviarlo. */
export function AdminPaymentsView() {
  const { data = [], isLoading, isError, refetch } = useAdminReceipts();
  const [filter, setFilter] = useState<Filter>("pending");
  const [toReject, setToReject] = useState<AdminReceipt | null>(null);
  const review = useAdminAction(reviewReceiptRequest);
  const rows = filter === "pending" ? data.filter((r) => r.status === "pending") : data;
  const pending = data.filter((r) => r.status === "pending").length;

  const run = (r: AdminReceipt, action: "approve" | "reject") =>
    review.mutate({ id: r.id, action }, {
      onSuccess: () => toast({ title: action === "approve" ? "Pago aprobado" : "Pago rechazado", description: r.playerName, variant: action === "approve" ? "success" : undefined }),
      onError: (e) => toast({ variant: "destructive", title: "No pudimos actualizar el pago", description: errorText(e) }),
    });

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Las cuentas donde transfieren los jugadores se gestionan en el administrador de cuentas bancarias que ya existia. */}
        <Link href={ADMIN_ROUTES.accounts} className="text-label font-bold text-night-muted underline hover:text-night-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch" data-testid="admin-payment-accounts-link">
          Administrar cuentas de pago (Perú)
        </Link>
      </div>
      <AdminPills options={FILTERS.map((f) => (f.id === "pending" ? { ...f, label: `Por revisar (${pending})` } : f))} value={filter} onChange={setFilter} />
      <AdminTableState isLoading={isLoading} isError={isError} empty={rows.length === 0} columns={6} onRetry={() => refetch()}>
        <AdminTable minWidth={960}>
          <AdminThead>
            <tr><AdminTh>Jugador</AdminTh><AdminTh>Partido</AdminTh><AdminTh align="right">Monto</AdminTh><AdminTh>Comprobante</AdminTh><AdminTh>Estado</AdminTh><AdminActionsTh /></tr>
          </AdminThead>
          <AdminTbody>
            {rows.map((r) => (
              <AdminTr key={r.id} data-testid={`admin-receipt-${r.id}`}>
                <AdminTd tone="primary">{r.playerName}<AdminSub>{r.playerEmail}</AdminSub></AdminTd>
                <AdminTd>{r.matchTitle}<AdminSub>{dayLabel(r.startsAt)} · {timeLabel(r.startsAt)}</AdminSub></AdminTd>
                <AdminTd align="right" tone="primary">{priceLabel(r.amount)}<AdminSub>{r.guests > 0 ? `${1 + r.guests} entradas` : "1 entrada"}</AdminSub></AdminTd>
                <AdminTd>
                  <a href={r.receiptUrl} target="_blank" rel="noreferrer" className="inline-block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch" aria-label={`Abrir el comprobante de ${r.playerName}`}>
                    <img src={r.receiptUrl} alt="" loading="lazy" className="h-16 w-12 rounded-sm border border-night-border object-cover" />
                  </a>
                </AdminTd>
                <AdminTd><AdminBadge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</AdminBadge></AdminTd>
                <AdminActionsTd>
                  {r.status === "pending" && (
                    <>
                      <AdminButton compact tone="pitch" disabled={review.isPending} onClick={() => run(r, "approve")}>Aprobar</AdminButton>
                      <AdminButton compact tone="danger" disabled={review.isPending} onClick={() => setToReject(r)}>Rechazar</AdminButton>
                    </>
                  )}
                </AdminActionsTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
      <AdminConfirm
        open={!!toReject}
        onOpenChange={(o) => !o && setToReject(null)}
        title="¿Rechazar este comprobante?"
        description={toReject ? `${toReject.playerName} tendrá 10 minutos para enviar otro; si no, la entrada se libera.` : undefined}
        confirmLabel="Rechazar"
        destructive
        onConfirm={() => toReject && run(toReject, "reject")}
      />
    </div>
  );
}

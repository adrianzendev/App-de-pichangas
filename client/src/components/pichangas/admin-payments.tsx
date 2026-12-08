import { ChipGroup } from "@/components/ui/chip";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { ImageOff } from "lucide-react";
import { Link } from "wouter";
import { AdminActionsTd, AdminActionsTh, AdminConfirm, AdminSub, AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr } from "@/components/pichangas/admin-ui";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { reviewReceiptRequest, useAdminAction, useAdminReceipts, type AdminReceipt } from "@/lib/admin-pichangas";
import { HOLD_MINUTES, dayLabel, priceLabel, time12Label } from "@/lib/pichangas";
import { pluralizeEs } from "@/lib/pluralize";
import { RING } from "@/components/pichangas/night-controls";
import { ADMIN_ROUTES } from "@/lib/routes";
import { errorText } from "@/lib/mutation-toasts";
import { Button } from "@/components/ui/button";
import { ImageViewerTrigger } from "@/components/ui/image-viewer";

type Filter = "pending" | "all";
const FILTERS = [{ id: "pending", label: "Por revisar" }, { id: "all", label: "Todos" }] as const;

const STATUS: Record<AdminReceipt["status"], { label: string; tone: "info" | "success" | "danger" }> = {
  pending: { label: "Por revisar", tone: "info" },
  approved: { label: "Aprobado", tone: "success" },
  rejected: { label: "Rechazado", tone: "danger" },
};


// Miniatura del comprobante; si el archivo ya no existe (subidas viejas al disco) muestra un aviso en vez de la imagen rota.
function ReceiptThumb({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  return broken
    ? <span className="flex h-16 w-12 items-center justify-center rounded-thumb border border-night-border bg-night-high text-night-muted" title="El archivo ya no existe"><ImageOff className="size-icon-md" aria-hidden /><span className="sr-only">Sin imagen</span></span>
    : <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className="h-16 w-12 rounded-thumb border border-night-border bg-night-high object-contain" />;
}

/** Pagos manuales: comprobantes que enviaron los jugadores. Aprobar confirma el cupo; rechazar le da unos minutos (HOLD_MINUTES) para reenviarlo. */
export function AdminPaymentsView() {
  const { data = [], isLoading, isError, isRefetching, refetch } = useAdminReceipts();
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
        <Link href={ADMIN_ROUTES.accounts} className={cn("rounded-sm text-label font-semibold text-night-muted underline hover:text-night-text", RING)} data-testid="admin-payment-accounts-link">
          Administrar cuentas de pago (Perú)
        </Link>
      </div>
      <ChipGroup ariaLabel="Filtrar comprobantes" options={FILTERS.map((f) => (f.id === "pending" ? { ...f, label: `Por revisar (${pending})` } : f))} value={filter} onChange={setFilter} />
      <AdminTableState isLoading={isLoading} isError={isError} empty={rows.length === 0} columns={6} onRetry={() => refetch()} retrying={isRefetching}
        emptyTitle={filter === "pending" ? "No hay comprobantes por revisar" : "Aún no hay comprobantes"}
        emptyDescription="Aparecen aquí cuando un jugador envía su pago por transferencia."
        emptyAction={filter === "pending" && data.length > 0 ? <Button variant="secondary" onClick={() => setFilter("all")}>Ver todos</Button> : undefined}>
        <AdminTable minWidth={960}>
          <AdminThead>
            <tr><AdminTh>Jugador</AdminTh><AdminTh>Partido</AdminTh><AdminTh align="right">Monto</AdminTh><AdminTh>Comprobante</AdminTh><AdminTh>Estado</AdminTh><AdminActionsTh /></tr>
          </AdminThead>
          <AdminTbody>
            {rows.map((r) => (
              <AdminTr key={r.id} data-testid={`admin-receipt-${r.id}`}>
                <AdminTd tone="primary">{r.playerName}<AdminSub>{r.playerEmail}</AdminSub></AdminTd>
                <AdminTd>{r.matchTitle}<AdminSub>{dayLabel(r.startsAt)} {time12Label(r.startsAt)}</AdminSub></AdminTd>
                <AdminTd align="right" tone="primary">{priceLabel(r.amount)}<AdminSub>{1 + r.guests} {pluralizeEs(1 + r.guests, "entrada")}</AdminSub></AdminTd>
                <AdminTd>
                  <ImageViewerTrigger src={r.receiptUrl} title={`Comprobante de ${r.playerName}`} label={`Ver el comprobante de ${r.playerName}`} className="inline-block rounded-thumb">
                    <ReceiptThumb src={r.receiptUrl} />
                  </ImageViewerTrigger>
                </AdminTd>
                <AdminTd><Badge size="sm" variant={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></AdminTd>
                <AdminActionsTd>
                  {r.status === "pending" && (
                    <>
                      <Button variant="primary" size="xs" disabled={review.isPending} onClick={() => run(r, "approve")} aria-label={`Aprobar pago de ${r.playerName}`}>Aprobar</Button>
                      <Button variant="danger-outline" size="xs" disabled={review.isPending} onClick={() => setToReject(r)} aria-label={`Rechazar pago de ${r.playerName}`}>Rechazar</Button>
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
        description={toReject ? `${toReject.playerName} tendrá ${HOLD_MINUTES} minutos para enviar otro; si no, la entrada se libera.` : undefined}
        confirmLabel="Rechazar"
        destructive
        onConfirm={() => toReject && run(toReject, "reject")}
      />
    </div>
  );
}

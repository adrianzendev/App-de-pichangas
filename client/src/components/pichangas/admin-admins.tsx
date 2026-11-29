import { AdminBadge, AdminSub, AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr } from "@/components/pichangas/admin-ui";
import { useAdminAdmins } from "@/lib/admin-pichangas";

const ROLE: Record<string, string> = { agent: "Agente", admin: "Administrador" };

function lastSeenLabel(iso: string | null) {
  if (!iso) return "Nunca";
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (min < 1) return "Ahora";
  if (min < 60) return `Hace ${min} min`;
  if (min < 1440) return `Hace ${Math.round(min / 60)} h`;
  return `Hace ${Math.round(min / 1440)} d`;
}

/** Administradores del panel (solo lectura): la cuenta principal y las de rol agente/administrador. */
export function AdminAdminsView() {
  const { data = [], isLoading, isError, refetch } = useAdminAdmins();
  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <AdminTableState isLoading={isLoading} isError={isError} empty={data.length === 0} columns={4} onRetry={() => refetch()}>
        <AdminTable minWidth={720}>
          <AdminThead>
            <tr><AdminTh>Administrador</AdminTh><AdminTh>Rol</AdminTh><AdminTh>Última vez</AdminTh><AdminTh>Estado</AdminTh></tr>
          </AdminThead>
          <AdminTbody>
            {data.map((a) => (
              <AdminTr key={a.id} data-testid={`admin-admin-${a.id}`}>
                <AdminTd tone="primary">{a.name}<AdminSub>{a.email}</AdminSub></AdminTd>
                <AdminTd>{a.role ? (ROLE[a.role] ?? a.role) : "Administrador principal"}</AdminTd>
                <AdminTd tone="secondary">{lastSeenLabel(a.lastSeen)}</AdminTd>
                <AdminTd>{a.status === "suspended" ? <AdminBadge tone="danger">Suspendido</AdminBadge> : <AdminBadge tone="success">Activo</AdminBadge>}</AdminTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
    </div>
  );
}

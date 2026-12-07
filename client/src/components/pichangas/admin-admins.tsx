import { Badge } from "@/components/ui/badge";
import { AdminSub, AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr } from "@/components/pichangas/admin-ui";
import { getTimeAgo } from "@/lib/connection-utils";
import { useAdminAdmins } from "@/lib/admin-pichangas";

const ROLE: Record<string, string> = { agent: "Agente", admin: "Administrador" };

/** Administradores del panel (solo lectura): la cuenta principal y las de rol agente/administrador. */
export function AdminAdminsView() {
  const { data = [], isLoading, isError, isRefetching, refetch } = useAdminAdmins();
  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <AdminTableState isLoading={isLoading} isError={isError} empty={data.length === 0} columns={4} onRetry={() => refetch()} retrying={isRefetching} emptyTitle="Aún no hay administradores">
        <AdminTable minWidth={720}>
          <AdminThead>
            <tr><AdminTh>Administrador</AdminTh><AdminTh>Rol</AdminTh><AdminTh>Última vez</AdminTh><AdminTh>Estado</AdminTh></tr>
          </AdminThead>
          <AdminTbody>
            {data.map((a) => (
              <AdminTr key={a.id} data-testid={`admin-admin-${a.id}`}>
                <AdminTd tone="primary">{a.name}<AdminSub>{a.email}</AdminSub></AdminTd>
                <AdminTd>{a.role ? (ROLE[a.role] ?? a.role) : "Administrador principal"}</AdminTd>
                <AdminTd tone="secondary">{a.lastSeen ? getTimeAgo(a.lastSeen) : "Nunca"}</AdminTd>
                <AdminTd>{a.status === "suspended" ? <Badge size="sm" variant="danger">Suspendido</Badge> : <Badge size="sm" variant="success">Activo</Badge>}</AdminTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
    </div>
  );
}

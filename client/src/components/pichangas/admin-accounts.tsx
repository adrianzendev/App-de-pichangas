import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DEFAULT_COUNTRY, DEFAULT_CURRENCY } from "@shared/site";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BankAccount } from "@shared/schema";
import { AdminActionsTd, AdminActionsTh, AdminConfirm, AdminFormDialog, AdminSub, AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr, useFormRoute } from "@/components/pichangas/admin-ui";
import { toast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { BANK_ACCOUNT_TYPES } from "@/lib/options";
import { errorText } from "@/lib/mutation-toasts";
import { Button } from "@/components/ui/button";

// Cuentas donde los jugadores transfieren el pago manual (se muestran en "Transfiere" al pagar). Usa los mismos endpoints
// /api/bank-accounts que ya existian (solo administrador). Aqui solo se manejan cuentas de Perú.

const TYPE_OPTIONS = BANK_ACCOUNT_TYPES.map((o) => ({ value: o.value, label: o.label }));
const TYPE_LABEL = Object.fromEntries(TYPE_OPTIONS.map((o) => [o.value, o.label]));

interface AccountState { bankName: string; accountHolder: string; accountNumber: string; accountType: string }
const EMPTY: AccountState = { bankName: "", accountHolder: "", accountNumber: "", accountType: "billetera" };

function AccountForm({ open, account, saving, onClose, onSubmit }: {
  open: boolean; account: BankAccount | null; saving: boolean; onClose: () => void; onSubmit: (d: AccountState) => void;
}) {
  const [f, setF] = useState<AccountState>(EMPTY);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setTried(false);
    setF(account ? { bankName: account.bankName, accountHolder: account.accountHolder, accountNumber: account.accountNumber, accountType: account.accountType } : EMPTY);
  }, [open, account?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof AccountState>(k: K, v: string) => setF((s) => ({ ...s, [k]: v }));
  const bad = { bankName: f.bankName.trim().length < 2, accountHolder: f.accountHolder.trim().length < 3, accountNumber: f.accountNumber.trim().length < 6 };
  const submit = () => {
    setTried(true);
    if (Object.values(bad).some(Boolean)) return;
    onSubmit({ bankName: f.bankName.trim(), accountHolder: f.accountHolder.trim(), accountNumber: f.accountNumber.trim(), accountType: f.accountType });
  };
  return (
    <AdminFormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={account ? "Editar cuenta" : "Nueva cuenta de pago"}
      testId="admin-account-form"
      onCancel={onClose}
      onSubmit={submit}
      submitLabel={saving ? "Guardando…" : account ? "Guardar cambios" : "Crear cuenta"}
      saving={saving}
    >
      <Field label="Banco o billetera" required htmlFor="acc-bank" error={tried && bad.bankName && "Escribe el nombre (por ejemplo Yape, Plin, BCP)."}>
        <Input id="acc-bank" value={f.bankName} onChange={(e) => set("bankName", e.target.value)} placeholder="Yape" />
      </Field>
      <Field label="Titular" required htmlFor="acc-holder" error={tried && bad.accountHolder && "Escribe el nombre del titular."}>
        <Input id="acc-holder" value={f.accountHolder} onChange={(e) => set("accountHolder", e.target.value)} />
      </Field>
      <Field label="Número de cuenta o celular" required htmlFor="acc-number" error={tried && bad.accountNumber && "Escribe el número completo."}>
        <Input id="acc-number" inputMode="numeric" value={f.accountNumber} onChange={(e) => set("accountNumber", e.target.value)} />
      </Field>
      <Field label="Tipo" htmlFor="acc-type">
        <SelectField id="acc-type" options={TYPE_OPTIONS} value={f.accountType} onChange={(e) => set("accountType", e.target.value)} />
      </Field>
    </AdminFormDialog>
  );
}

/** Cuentas de pago de Perú: crear, editar, activar/desactivar y eliminar. */
export function AdminAccountsView() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError, isRefetching, refetch } = useQuery<BankAccount[]>({ queryKey: ["/api/bank-accounts"] });
  const accounts = data.filter((a) => a.countryCode === DEFAULT_COUNTRY);
  const [form, setForm] = useFormRoute<BankAccount>(accounts);
  const [toDelete, setToDelete] = useState<BankAccount | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["/api/bank-accounts"] });
    qc.invalidateQueries({ queryKey: ["/api/pichangas/payment-accounts"] });
  };
  const save = useMutation({
    mutationFn: async (v: { id?: string; data: AccountState }) => (
      v.id
        ? apiRequest("PATCH", `/api/bank-accounts/${v.id}`, v.data)
        : apiRequest("POST", "/api/bank-accounts", { ...v.data, countryCode: DEFAULT_COUNTRY, currency: DEFAULT_CURRENCY })
    ).then((r) => r.json()),
    onSuccess: refresh,
  });
  const toggle = useMutation({
    mutationFn: async (a: BankAccount) => (await apiRequest("PATCH", `/api/bank-accounts/${a.id}`, { isActive: !a.isActive })).json(),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => (await apiRequest("DELETE", `/api/bank-accounts/${id}`)).json(),
    onSuccess: refresh,
  });

  const onSubmit = (d: AccountState) =>
    save.mutate({ id: form?.id, data: d }, {
      onSuccess: () => { toast({ title: form ? "Cuenta actualizada" : "Cuenta creada", description: d.bankName, variant: "success" }); setForm(undefined); },
      onError: (e) => toast({ variant: "destructive", title: "No pudimos guardar la cuenta", description: errorText(e) }),
    });

  if (form !== undefined) {
    return (
      <AccountForm open={form !== undefined} account={form ?? null} saving={save.isPending} onClose={() => setForm(undefined)} onSubmit={onSubmit} />
    );
  }

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="flex items-center justify-between gap-3">
        <p className="text-label text-night-muted">Las cuentas activas aparecen en «Transfiere» cuando un jugador paga por transferencia.</p>
        <Button variant="primary" onClick={() => setForm(null)} data-testid="admin-account-new">Nueva cuenta</Button>
      </div>
      <AdminTableState isLoading={isLoading} isError={isError} empty={accounts.length === 0} columns={5} onRetry={() => refetch()} retrying={isRefetching}
        emptyTitle="Aún no hay cuentas de pago" emptyDescription="Crea una para que los jugadores sepan dónde transferir."
        emptyAction={<Button variant="primary" onClick={() => setForm(null)}>Nueva cuenta</Button>}>
        <AdminTable minWidth={880}>
          <AdminThead>
            <tr><AdminTh>Banco o billetera</AdminTh><AdminTh>Titular</AdminTh><AdminTh>Número</AdminTh><AdminTh>Estado</AdminTh><AdminActionsTh /></tr>
          </AdminThead>
          <AdminTbody>
            {accounts.map((a) => (
              <AdminTr key={a.id} data-testid={`admin-account-${a.id}`} onOpen={() => setForm(a)}>
                <AdminTd tone="primary">{a.bankName}<AdminSub>{TYPE_LABEL[a.accountType] ?? a.accountType} · {a.currency}</AdminSub></AdminTd>
                <AdminTd>{a.accountHolder}</AdminTd>
                <AdminTd tone="primary">{a.accountNumber}</AdminTd>
                <AdminTd>{a.isActive ? <Badge size="sm" variant="success">Activa</Badge> : <Badge size="sm" variant="muted">Oculta</Badge>}</AdminTd>
                <AdminActionsTd>
                  <Button variant="secondary" size="xs" onClick={() => setForm(a)}>Editar</Button>
                  <Button variant="secondary" size="xs" isLoading={toggle.isPending && toggle.variables?.id === a.id} onClick={() => toggle.mutate(a, { onError: (e) => toast({ variant: "destructive", title: "No pudimos cambiar el estado", description: errorText(e) }) })}>{a.isActive ? "Ocultar" : "Mostrar"}</Button>
                  <Button variant="danger-outline" size="xs" onClick={() => setToDelete(a)}>Eliminar</Button>
                </AdminActionsTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
      <AdminConfirm
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="¿Eliminar esta cuenta?"
        description={toDelete ? `${toDelete.bankName} · ${toDelete.accountNumber}. Los jugadores dejarán de verla al pagar.` : undefined}
        confirmLabel="Eliminar cuenta"
        destructive
        onConfirm={() => toDelete && remove.mutate(toDelete.id, {
          onSuccess: () => toast({ title: "Cuenta eliminada", description: toDelete.bankName }),
          onError: (e) => toast({ variant: "destructive", title: "No pudimos eliminar la cuenta", description: errorText(e) }),
        })}
      />
    </div>
  );
}

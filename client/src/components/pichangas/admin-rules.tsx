import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/ui/select";
import { CheckboxField } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { RULE_LIMITS } from "@shared/limits";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { AdminActionsTd, AdminActionsTh, AdminConfirm, AdminFormDialog, AdminSub, AdminTable, AdminTableState, AdminTbody, AdminTd, AdminTh, AdminThead, AdminTr, useFormRoute } from "@/components/pichangas/admin-ui";

import { toast } from "@/hooks/use-toast";
import { errorText } from "@/lib/mutation-toasts";
import {
  createRuleRequest, deleteRuleRequest, moveRuleRequest, updateRuleRequest, useAdminAction, useAdminRules,
  type AdminRule, type AdminRuleInput,
} from "@/lib/admin-pichangas";
import { Button } from "@/components/ui/button";

const ICON_OPTIONS = [
  { value: "clock", label: "Reloj (puntualidad)" },
  { value: "footwear", label: "Calzado" },
  { value: "shield", label: "Escudo (respeto)" },
  { value: "info", label: "Información" },
];
const EMPTY: AdminRuleInput = { title: "", description: "", icon: "shield", isActive: true };

function RuleForm({ rule, open, saving, onClose, onSubmit }: {
  rule: AdminRule | null; open: boolean; saving: boolean; onClose: () => void; onSubmit: (d: AdminRuleInput) => void;
}) {
  const [f, setF] = useState<AdminRuleInput>(EMPTY);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (open) { setF(rule ? { title: rule.title, description: rule.description, icon: rule.icon, isActive: rule.isActive } : EMPTY); setTried(false); }
  }, [open, rule?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const badTitle = f.title.trim().length < RULE_LIMITS.title.min;
  const badDesc = f.description.trim().length < RULE_LIMITS.description.min;
  const submit = () => { setTried(true); if (!badTitle && !badDesc) onSubmit({ ...f, title: f.title.trim(), description: f.description.trim() }); };
  return (
    <AdminFormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={rule ? "Editar regla" : "Nueva regla"}
      onCancel={onClose}
      onSubmit={submit}
      submitLabel={saving ? "Guardando…" : "Guardar"}
      saving={saving}
    >
      <Field label="Título" required htmlFor="ru-title" error={tried && badTitle && "Mínimo 3 caracteres."}>
        <Input id="ru-title" value={f.title} maxLength={RULE_LIMITS.title.max} onChange={(e) => setF({ ...f, title: e.target.value })} />
      </Field>
      <Field label="Descripción" required htmlFor="ru-desc" error={tried && badDesc && "Mínimo 3 caracteres."} hint={<>Usa {"{hora}"} para mostrar la hora de inicio de cada partido.</>}>
        <Textarea id="ru-desc" rows={3} maxLength={RULE_LIMITS.description.max} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </Field>
      <Field label="Ícono" htmlFor="ru-icon">
        <SelectField id="ru-icon" options={ICON_OPTIONS} value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} />
      </Field>
      <CheckboxField id="ru-active" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} label="Activa: visible para los jugadores" />
    </AdminFormDialog>
  );
}

// Sección "Reglas" del panel: lo que se muestra como reglas del encuentro en el detalle y el pase de todos los partidos.
export function AdminRulesView() {
  const { data = [], isLoading, isError, isRefetching, refetch } = useAdminRules();
  const create = useAdminAction(createRuleRequest);
  const update = useAdminAction(updateRuleRequest);
  const move = useAdminAction(moveRuleRequest);
  const remove = useAdminAction(deleteRuleRequest);
  // form: undefined = cerrado, null = regla nueva, AdminRule = editando.
  const [form, setForm] = useFormRoute<AdminRule>(data);
  const [toDelete, setToDelete] = useState<AdminRule | null>(null);

  const save = (d: AdminRuleInput) => {
    const opts = {
      onSuccess: () => { toast({ title: form ? "Regla actualizada" : "Regla creada", variant: "success" }); setForm(undefined); },
      onError: (e: unknown) => toast({ variant: "destructive", title: "No pudimos guardar la regla", description: errorText(e) }),
    };
    if (form) update.mutate({ id: form.id, data: d }, opts); else create.mutate(d, opts);
  };

  if (form !== undefined) {
    return (
      <RuleForm rule={form ?? null} open={form !== undefined} saving={create.isPending || update.isPending} onClose={() => setForm(undefined)} onSubmit={save} />
    );
  }

  return (
    <div className="flex flex-1 flex-col space-y-section-gap">
      <div className="flex justify-end"><Button variant="primary" onClick={() => setForm(null)}>Nueva regla</Button></div>
      <AdminTableState isLoading={isLoading} isError={isError} empty={data.length === 0} columns={4} onRetry={() => refetch()} retrying={isRefetching}
        emptyTitle="Aún no hay reglas" emptyDescription="Las reglas se muestran en el detalle y en la entrada de cada partido."
        emptyAction={<Button variant="primary" onClick={() => setForm(null)}>Nueva regla</Button>}>
        <AdminTable minWidth={760}>
          <AdminThead><tr><AdminTh>Regla</AdminTh><AdminTh>Estado</AdminTh><AdminTh align="center">Orden</AdminTh><AdminActionsTh /></tr></AdminThead>
          <AdminTbody>
            {data.map((r, i) => (
              <AdminTr key={r.id} onOpen={() => setForm(r)}>
                <AdminTd tone="primary">{r.title}<AdminSub>{r.description}</AdminSub></AdminTd>
                <AdminTd>{r.isActive ? <Badge size="sm" variant="success">Activa</Badge> : <Badge size="sm" variant="muted">Oculta</Badge>}</AdminTd>
                <AdminTd align="center" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-center gap-1">
                    <Button variant="secondary" size="xs" aria-label={`Subir ${r.title}`} disabled={i === 0 || move.isPending} onClick={() => move.mutate({ id: r.id, direction: "up" })}><ArrowUp className="size-icon-md" /></Button>
                    <Button variant="secondary" size="xs" aria-label={`Bajar ${r.title}`} disabled={i === data.length - 1 || move.isPending} onClick={() => move.mutate({ id: r.id, direction: "down" })}><ArrowDown className="size-icon-md" /></Button>
                  </div>
                </AdminTd>
                <AdminActionsTd>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" size="xs" onClick={() => setForm(r)}>Editar</Button>
                    <Button variant="danger-outline" size="xs" onClick={() => setToDelete(r)}>Eliminar</Button>
                  </div>
                </AdminActionsTd>
              </AdminTr>
            ))}
          </AdminTbody>
        </AdminTable>
      </AdminTableState>
      <AdminConfirm
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="¿Eliminar esta regla?"
        description={toDelete ? `${toDelete.title}. Deja de mostrarse en todos los partidos. Si solo quieres ocultarla un tiempo, edítala y desmarca "Activa".` : undefined}
        confirmLabel="Eliminar regla"
        destructive
        onConfirm={() => toDelete && remove.mutate(toDelete.id, {
          onSuccess: () => toast({ title: "Regla eliminada", description: toDelete.title }),
          onError: (e) => toast({ variant: "destructive", title: "No pudimos eliminar la regla", description: errorText(e) }),
        })}
      />
    </div>
  );
}

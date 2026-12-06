import { useEffect, useState, type FormEvent } from "react";
import { Combobox } from "@/components/ui/combobox";
import { FIELD_COMPLETE } from "@/components/ui/input";
import { DateTimeField } from "@/components/ui/datetime-field";
import { AdminFormDialog, AdminInput, AdminSelect } from "@/components/pichangas/admin-ui";
import { MatchCoverField } from "@/components/pichangas/match-cover-field";
import { NightField, NightTextarea } from "@/components/pichangas/night-controls";
import { PAGE_NARROW, PitchButton } from "@/components/pichangas/night-ui";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn } from "@/lib/utils";
import { pluralizeEs } from "@/lib/pluralize";
import { FORMAT_LABEL, GENDER_LABEL, LEVEL_LABEL, useMatch } from "@/lib/pichangas";
import type { AdminMatch, AdminMatchInput, AdminVenue } from "@/lib/admin-pichangas";
import { MATCH_DESCRIPTION_MAX, MATCH_LIMITS, MATCH_MAPS_URL_MAX } from "@shared/limits";
import { venueAddressLink } from "@/lib/pichangas";
import { isoToLimaInput, limaInputToIso } from "@/lib/date-format";

const { durationMinutes: DURATION, maxPlayers: PLAYERS, pricePerPlayer: PRICE } = MATCH_LIMITS;

const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const FORMATS = toOptions(FORMAT_LABEL);
const LEVELS = toOptions(LEVEL_LABEL);
const ALL_GENDERS = toOptions(GENDER_LABEL);
// "Mixto" ya no se ofrece al crear; solo aparece al editar un partido que ya es mixto, para no dejar el campo vacio.
const GENDERS = ALL_GENDERS.filter((g) => g.value !== "mixto");

interface FormState {
  venueId: string; title: string; description: string; mapsUrl: string; startsAt: string;
  durationMinutes: string; format: string; level: string; gender: string; maxPlayers: string; pricePerPlayer: string;
  photos: string[];
}

const EMPTY: FormState = {
  venueId: "", title: "", description: "", mapsUrl: "", startsAt: "", durationMinutes: "60",
  format: "futbol_7", level: "recreativo", gender: "varones", maxPlayers: "14", pricePerPlayer: "0", photos: [],
};

const fromMatch = (m: AdminMatch): FormState => ({
  venueId: m.venue.id, title: m.title, description: m.description ?? "", mapsUrl: m.mapsUrl || venueAddressLink(m.venue) || "", startsAt: isoToLimaInput(m.startsAt),
  durationMinutes: String(m.durationMinutes), format: m.format, level: m.level, gender: m.gender,
  maxPlayers: String(m.maxPlayers), pricePerPlayer: String(Number(m.pricePerPlayer)), photos: m.photos ?? [],
});

/** Borde oscuro = el campo ya tiene un dato valido; borde claro = falta. */
const filled = (ok: unknown) => (ok ? FIELD_COMPLETE : undefined);

type VenueOption = Pick<AdminVenue, "id" | "name" | "district" | "city" | "isActive" | "address">;

/** Enlace de Google Maps de la cancha (el pegado en su direccion); "" si no tiene. */
const venueLink = (venues: VenueOption[], id: string) => { const v = venues.find((x) => x.id === id); return v ? venueAddressLink(v) ?? "" : ""; };

/** Estado y validacion del formulario de partido. `active` = la pantalla esta abierta (al abrirla se reinicia con el partido dado). */
function useMatchForm(match: AdminMatch | null, active: boolean, venues: VenueOption[]) {
  const [f, setF] = useState<FormState>(EMPTY);
  const [tried, setTried] = useState(false);
  useEffect(() => { if (active) { setF(match ? fromMatch(match) : EMPTY); setTried(false); } }, [active, match?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const max = Number(f.maxPlayers);
  const duration = Number(f.durationMinutes);
  const price = Number(f.pricePerPlayer);
  const errors = {
    venueId: !f.venueId,
    title: f.title.trim().length < MATCH_LIMITS.title.min,
    startsAt: !f.startsAt,
    durationMinutes: !(duration >= DURATION.min && duration <= DURATION.max),
    maxPlayers: !(Number.isInteger(max) && max >= PLAYERS.min && max <= PLAYERS.max),
    pricePerPlayer: !(price >= PRICE.min && price <= PRICE.max),
    mapsUrl: f.mapsUrl.trim() !== "" && !/^https?:\/\/\S+$/i.test(f.mapsUrl.trim()),
  };
  const err = (k: keyof typeof errors) => tried && errors[k];

  /** Valida; con errores los muestra y devuelve null. */
  const build = (): AdminMatchInput | null => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return null;
    return {
      venueId: f.venueId, title: f.title.trim(), description: f.description.trim() || null,
      // Igual al de la cancha = sin enlace propio: sigue a la cancha si luego cambia su enlace.
      mapsUrl: f.mapsUrl.trim() && f.mapsUrl.trim() !== venueLink(venues, f.venueId) ? f.mapsUrl.trim() : null,
      startsAt: limaInputToIso(f.startsAt), durationMinutes: duration, format: f.format, level: f.level,
      gender: f.gender, maxPlayers: max, pricePerPlayer: price, photos: f.photos,
    };
  };
  return { f, set, err, errors, build };
}

/** Campos del partido: una sola fuente para el dialogo del admin y la pagina del host. */
// Inscritos del partido (solo al editar uno existente): quien pagó, quien espera comprobante y los suplentes.
function MatchRoster({ matchId }: { matchId: string }) {
  const { data, isLoading, isError } = useMatch(matchId);
  const players = data?.players ?? [];
  const confirmed = players.filter((p) => p.status === "confirmed");
  const waitlist = players.filter((p) => p.status === "waitlist");
  const badge = (p: (typeof players)[number]) => p.status === "waitlist" ? <Badge variant="neutral">Suplente</Badge>
    : p.paid ? <Badge variant="success">Inscrito</Badge>
    : p.receiptStatus === "pending" ? <Badge variant="outline">En verificación</Badge>
    : <Badge variant="outline">Reservado</Badge>;
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-card-pad" aria-label="Inscritos" data-testid="match-roster">
      <h3 className="text-body font-semibold">Inscritos{data ? ` (${confirmed.length})` : ""}</h3>
      {isLoading ? <p className="text-label text-night-muted">Cargando…</p>
        : isError ? <p className="text-label text-night-muted">No se pudieron cargar los inscritos.</p>
        : players.length === 0 ? <p className="text-label text-night-muted">Todavía no hay jugadores inscritos.</p>
        : (
          <ul className="space-y-2">
            {[...confirmed, ...waitlist].map((p) => (
              <li key={p.userId} className="flex items-center gap-3">
                <UserAvatar name={p.name} avatar={p.avatar || undefined} size="sm" />
                <span className="min-w-0 flex-1 truncate text-body">{p.name}{p.guests > 0 && <span className="text-night-muted"> +{p.guests} {pluralizeEs(p.guests, "acompañante")}</span>}</span>
                {badge(p)}
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

function MatchFields({ form, venues, match }: { form: ReturnType<typeof useMatchForm>; venues: VenueOption[]; match: AdminMatch | null }) {
  const { f, set, err, errors } = form;
  const venueOptions = venues
    .filter((v) => v.isActive || v.id === match?.venue.id)
    .map((v) => ({ value: v.id, label: `${v.name} (${v.district}, ${v.city})` }));
  return (
    <>
      <NightField label="Título" required error={err("title") && "Mínimo 3 caracteres."}>
        {(c) => <AdminInput {...c} className={filled(!errors.title)} value={f.title} maxLength={MATCH_LIMITS.title.max} placeholder="Ej.: Pichanga del martes en Miraflores" onChange={(e) => set("title", e.target.value)} />}
      </NightField>
      <NightField label="Cancha" required error={err("venueId") && "Elige una cancha."}>
        {(c) => <Combobox {...c} className={filled(!errors.venueId)} options={venueOptions} value={f.venueId} onValueChange={(v) => { set("venueId", v); /* El enlace sigue a la cancha mientras no se haya cambiado a mano. */ if (!f.mapsUrl.trim() || f.mapsUrl.trim() === venueLink(venues, f.venueId)) set("mapsUrl", venueLink(venues, v)); }} searchPlaceholder="Elige una cancha" emptyMessage="No hay una cancha con ese nombre." />}
      </NightField>
      <NightField label="Fecha y hora (Lima)" required error={err("startsAt") && "Indica la fecha y la hora."}>
        {(c) => <DateTimeField id={c.id} className={filled(!errors.startsAt)} title="Fecha y hora del partido" hideQuick value={f.startsAt} onChange={(v) => set("startsAt", v)} />}
      </NightField>
      <div className="grid grid-cols-2 gap-field-gap">
        <NightField label="Formato" required>{(c) => <AdminSelect id={c.id} className={filled(f.format)} options={FORMATS} value={f.format} onChange={(e) => set("format", e.target.value)} />}</NightField>
        <NightField label="Nivel" required>{(c) => <AdminSelect id={c.id} className={filled(f.level)} options={LEVELS} value={f.level} onChange={(e) => set("level", e.target.value)} />}</NightField>
        <NightField label="Género" required>{(c) => <AdminSelect id={c.id} className={filled(f.gender)} options={match?.gender === "mixto" ? ALL_GENDERS : GENDERS} value={f.gender} onChange={(e) => set("gender", e.target.value)} />}</NightField>
        <NightField label="Duración (min)" required error={err("durationMinutes") && `Entre ${DURATION.min} y ${DURATION.max} minutos.`}>
          {(c) => <AdminInput {...c} className={filled(!errors.durationMinutes)} type="number" inputMode="numeric" min={DURATION.min} max={DURATION.max} value={f.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} />}
        </NightField>
        <NightField label="Entradas" required error={err("maxPlayers") && `Entre ${PLAYERS.min} y ${PLAYERS.max} entradas.`}>
          {(c) => <AdminInput {...c} className={filled(!errors.maxPlayers)} type="number" inputMode="numeric" min={PLAYERS.min} max={PLAYERS.max} value={f.maxPlayers} onChange={(e) => set("maxPlayers", e.target.value)} />}
        </NightField>
        <NightField label="Cuota (S/)" required error={err("pricePerPlayer") && `Entre S/ ${PRICE.min} y S/ ${PRICE.max}.`}>
          {(c) => <AdminInput {...c} className={filled(!errors.pricePerPlayer && f.pricePerPlayer !== "")} type="number" inputMode="decimal" min={PRICE.min} max={PRICE.max} step="0.5" value={f.pricePerPlayer} onChange={(e) => set("pricePerPlayer", e.target.value)} />}
        </NightField>
      </div>
      <NightField label="Enlace de Google Maps" optional hint="Cómo llegar. Se completa con el enlace de la cancha; puedes cambiarlo solo para este partido." error={err("mapsUrl") && "Pega un enlace que empiece con https://"}>
        {(c) => <AdminInput {...c} className={filled(f.mapsUrl.trim() && !errors.mapsUrl)} type="url" inputMode="url" maxLength={MATCH_MAPS_URL_MAX} placeholder="https://maps.app.goo.gl/…" value={f.mapsUrl} onChange={(e) => set("mapsUrl", e.target.value)} />}
      </NightField>
      <NightField label="Portadas" optional hint="La primera es la principal. Si no subes ninguna se usan las fotos de la cancha.">
        {(c) => <MatchCoverField id={c.id} value={f.photos} onChange={(photos) => set("photos", photos)} />}
      </NightField>
      <NightField label="Descripción" optional>
        {(c) => <NightTextarea {...c} className={filled(f.description.trim())} rows={8} maxLength={MATCH_DESCRIPTION_MAX} value={f.description} onChange={(e) => set("description", e.target.value)} />}
      </NightField>
      {match && <MatchRoster matchId={match.id} />}
    </>
  );
}

interface MatchFormProps {
  open: boolean;
  /** null = crear un partido nuevo. */
  match: AdminMatch | null;
  /** Canchas elegibles (el admin ve tambien las inactivas; el host solo las activas). */
  venues: VenueOption[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (data: AdminMatchInput) => void;
}

/** Formulario de partido en dialogo: lo usa el panel admin (crear y editar). */
export function MatchForm({ open, match, venues, saving, onClose, onSubmit }: MatchFormProps) {
  const form = useMatchForm(match, open, venues);
  const submit = () => { const data = form.build(); if (data) onSubmit(data); };
  return (
    <AdminFormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={match ? "Editar partido" : "Nuevo partido"}
      testId="admin-match-form"
      onCancel={onClose}
      onSubmit={submit}
      submitLabel={saving ? "Guardando…" : match ? "Guardar cambios" : "Crear partido"}
      submitDisabled={saving}
    >
      <MatchFields form={form} venues={venues} match={match} />
    </AdminFormDialog>
  );
}

/** Formulario de partido como pagina completa: lo usa el host (/play/host/new). */
export function MatchFormPage({ match = null, venues, saving, submitLabel, onCancel, onSubmit }: {
  match?: AdminMatch | null;
  venues: VenueOption[];
  saving: boolean;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (data: AdminMatchInput) => void;
}) {
  const form = useMatchForm(match, true, venues);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const data = form.build();
    if (data) onSubmit(data);
  };
  return (
    <form onSubmit={submit} noValidate className={cn(PAGE_NARROW, "space-y-field-gap")} aria-label="Datos del partido" data-testid="match-form-page">
      <MatchFields form={form} venues={venues} match={match} />
      <div className="flex gap-2 pt-2">
        <PitchButton variant="secondary" className="flex-1" onClick={onCancel}>Cancelar</PitchButton>
        <PitchButton type="submit" className="flex-1" isLoading={saving}>{saving ? "Guardando…" : submitLabel}</PitchButton>
      </div>
    </form>
  );
}

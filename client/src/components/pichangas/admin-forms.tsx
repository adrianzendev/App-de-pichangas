import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { NightInput } from "@/components/pichangas/night-controls";
import { UserAvatar } from "@/components/ui/user-avatar";
import { toast } from "@/hooks/use-toast";
import { PLAYER_AGE_MAX, PLAYER_AGE_MIN, POSITION_OPTIONS, SEX_OPTIONS, SURFACE_LABEL, birthDateRange, DEFAULT_CITY, venueAddressLink, venueAddressText } from "@/lib/pichangas";
import { IMAGE_ACCEPT, IMAGE_SOURCE_MAX_MB, EMAIL_MAX, GEO_NAME_MAX, PHONE_DIGITS, USER_NAME_MAX, VENUE_LIMITS } from "@shared/limits";
import { uploadPlayerPhoto, type AdminPlayer, type AdminPlayerInput, type AdminVenue, type AdminVenueInput } from "@/lib/admin-pichangas";
import { AdminField, AdminFormDialog, AdminInput, AdminSelect, AdminTextarea } from "@/components/pichangas/admin-ui";
import { ALIAS_MAX, BIO_MAX } from "@shared/limits";
import { Combobox } from "@/components/ui/combobox";
import { PERU_DISTRICTS, PERU_PROVINCES } from "@shared/peru-geo";
import { Button } from "@/components/ui/button";

const VENUE_STATUS = [{ value: "1", label: "Activa" }, { value: "0", label: "En revisión" }];
const SURFACES = Object.entries(SURFACE_LABEL).map(([value, label]) => ({ value, label }));

// ───────────── Cancha ─────────────

const geoNorm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const byName = (a: string, b: string) => a.localeCompare(b, "es");
/** Ciudades = nombres de provincia del Peru (ubigeo INEI), sin repetir. */
const CITY_NAMES = Array.from(new Set(PERU_PROVINCES.map(([, name]) => name))).sort(byName);
/** Distritos de todas las provincias que se llaman `city`. */
function districtsOf(city: string): string[] {
  const codes = PERU_PROVINCES.filter(([, name]) => geoNorm(name) === geoNorm(city)).map(([code]) => code);
  return Array.from(new Set(PERU_DISTRICTS.filter(([code]) => codes.some((p) => code.startsWith(p))).map(([, name]) => name))).sort(byName);
}
/** Opciones del combobox; si la cancha ya trae un valor escrito a mano que no esta en la lista, se agrega para no perderlo. */
const geoOptions = (names: string[], current: string) =>
  (current.trim() && !names.some((n) => geoNorm(n) === geoNorm(current)) ? [current, ...names] : names).map((n) => ({ value: n, label: n }));

interface VenueState { name: string; district: string; city: string; address: string; mapsLink: string; surface: string; pricePerHour: string; phone: string; isActive: string }
const EMPTY_VENUE: VenueState = { name: "", district: "", city: DEFAULT_CITY, address: "", mapsLink: "", surface: "grass_sintetico", pricePerHour: "", phone: "", isActive: "1" };

interface VenueFormProps {
  open: boolean;
  /** null = cancha nueva. */
  venue: AdminVenue | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (d: AdminVenueInput) => void;
  /** Solo al editar: activar o desactivar la cancha, y eliminarla (las mismas acciones de la lista). */
  onToggleActive?: () => void;
  onDelete?: () => void;
}

export function AdminVenueForm({ open, venue, saving, onClose, onSubmit, onToggleActive, onDelete }: VenueFormProps) {
  const [f, setF] = useState<VenueState>(EMPTY_VENUE);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setTried(false);
    setF(venue ? {
      name: venue.name, district: venue.district, city: venue.city, address: venueAddressText(venue), mapsLink: venueAddressLink(venue) ?? "", surface: venue.surface,
      pricePerHour: venue.pricePerHour ? String(Number(venue.pricePerHour)) : "", phone: venue.phone ?? "", isActive: venue.isActive ? "1" : "0",
    } : EMPTY_VENUE);
  }, [open, venue?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof VenueState>(k: K, v: string) => setF((s) => ({ ...s, [k]: v }));
  const cityOptions = useMemo(() => geoOptions(CITY_NAMES, f.city), [f.city]);
  const districtOptions = useMemo(() => geoOptions(districtsOf(f.city), f.district), [f.city, f.district]);
  const price = f.pricePerHour.trim() === "" ? null : Number(f.pricePerHour);
  const bad = {
    name: f.name.trim().length < VENUE_LIMITS.name.min,
    district: f.district.trim().length < VENUE_LIMITS.district.min,
    city: f.city.trim().length < VENUE_LIMITS.city.min,
    price: price !== null && !(price >= 0 && price <= 5000),
    link: f.mapsLink.trim() !== "" && !/^https?:\/\/\S+$/i.test(f.mapsLink.trim()),
    addressLen: [f.address.trim(), f.mapsLink.trim()].filter(Boolean).join(" ").length > VENUE_LIMITS.address.max,
  };
  const submit = () => {
    setTried(true);
    if (Object.values(bad).some(Boolean)) return;
    onSubmit({
      name: f.name.trim(), district: f.district.trim(), city: f.city.trim(), address: [f.address.trim(), f.mapsLink.trim()].filter(Boolean).join(" ") || null,
      surface: f.surface, pricePerHour: price, phone: f.phone.trim() || null,
      isActive: f.isActive === "1",
    });
  };

  return (
    <AdminFormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={venue ? "Editar cancha" : "Nueva cancha"}
      testId="admin-venue-form"
      onCancel={onClose}
      onSubmit={submit}
      submitLabel={saving ? "Guardando…" : venue ? "Guardar cambios" : "Crear cancha"}
      saving={saving}
    >
      <AdminField label="Nombre" required htmlFor="av-name" error={tried && bad.name && "Mínimo 3 caracteres."}>
        <AdminInput id="av-name" value={f.name} maxLength={VENUE_LIMITS.name.max} onChange={(e) => set("name", e.target.value)} />
      </AdminField>
      <div className="grid grid-cols-2 gap-field-gap">
        <AdminField label="Ciudad" required error={tried && bad.city && "Indica la ciudad."}>
          {(c) => (
            <Combobox
              {...c}
              options={cityOptions}
              value={f.city}
              onValueChange={(v) => setF((s) => ({ ...s, city: v, district: districtsOf(v).some((d) => geoNorm(d) === geoNorm(s.district)) ? s.district : "" }))}
              searchPlaceholder="Ej. Cusco"
              emptyMessage="No hay una ciudad con ese nombre."
            />
          )}
        </AdminField>
        <AdminField label="Distrito" required hint={!f.city.trim() ? "Elige primero la ciudad." : undefined} error={tried && bad.district && "Indica el distrito."}>
          {(c) => (
            <Combobox
              {...c}
              key={f.city}
              disabled={!f.city.trim()}
              options={districtOptions}
              value={f.district}
              onValueChange={(v) => set("district", v)}
              searchPlaceholder="Ej. San Jerónimo"
              emptyMessage="No hay un distrito con ese nombre."
            />
          )}
        </AdminField>
      </div>
      <AdminField label="Dirección" optional htmlFor="av-address">
        <AdminInput id="av-address" value={f.address} maxLength={VENUE_LIMITS.address.max} onChange={(e) => set("address", e.target.value)} />
      </AdminField>
      <AdminField label="Enlace de Google Maps" optional htmlFor="av-maps" error={tried && (bad.link ? "Pega un enlace que empiece con https://" : bad.addressLen && "Dirección y enlace son demasiado largos.")}>
        <AdminInput id="av-maps" type="url" inputMode="url" placeholder="https://maps.app.goo.gl/…" value={f.mapsLink} onChange={(e) => set("mapsLink", e.target.value)} />
      </AdminField>
      <AdminField label="Estado" htmlFor="av-status">
        <AdminSelect id="av-status" options={VENUE_STATUS} value={f.isActive} onChange={(e) => set("isActive", e.target.value)} />
      </AdminField>
      <div className="grid grid-cols-2 gap-field-gap">
        <AdminField label="Superficie" htmlFor="av-surface">
          <AdminSelect id="av-surface" options={SURFACES} value={f.surface} onChange={(e) => set("surface", e.target.value)} />
        </AdminField>
        <AdminField label="Por hora (S/)" optional htmlFor="av-price" error={tried && bad.price && "Entre 0 y 5000."}>
          <AdminInput id="av-price" type="number" inputMode="decimal" min={0} max={5000} value={f.pricePerHour} onChange={(e) => set("pricePerHour", e.target.value)} />
        </AdminField>
      </div>
      <AdminField label="Teléfono" optional htmlFor="av-phone">
        <AdminInput id="av-phone" type="tel" inputMode="tel" value={f.phone} maxLength={VENUE_LIMITS.phone.max} onChange={(e) => set("phone", e.target.value)} />
      </AdminField>
          {venue && (onToggleActive || onDelete) && (
        <div className="flex flex-wrap gap-2" aria-label="Acciones de la cancha">
          {onToggleActive && <Button variant="secondary" onClick={onToggleActive}>{venue.isActive ? "Desactivar" : "Aprobar"}</Button>}
          {onDelete && <Button variant="danger-outline" onClick={onDelete}>Eliminar</Button>}
        </div>
      )}
    </AdminFormDialog>
  );
}

// ───────────── Jugador ─────────────

interface PlayerFormProps {
  open: boolean;
  /** Que ficha es: "player"/"goalkeeper" = datos de juego (nacimiento, posicion); "host" = perfil de anfitrion. Son perfiles distintos: no se mezclan. */
  kind?: "player" | "host" | "goalkeeper";
  /** null = jugador nuevo. */
  player: AdminPlayer | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (d: AdminPlayerInput) => void;
  /** Acciones sobre la cuenta ya creada (ver como, suspender, eliminar): viven dentro de la ficha, no en la tabla. */
  actions?: ReactNode;
}

export function AdminPlayerForm({ open, kind = "player", player, saving, onClose, onSubmit, actions }: PlayerFormProps) {
  const isHostProfile = kind === "host";
  const noun = kind === "host" ? "anfitrión" : kind === "goalkeeper" ? "guardameta" : "jugador";
  // Cuenta nueva: nace en la lista desde la que se crea.
  const blank = { name: "", email: "", whatsapp: "", birthDate: "", position: kind === "goalkeeper" ? "portero" : "none", isHost: kind === "host" ? "host" : "player", alias: "", gender: "none", region: "", province: "", district: "", bio: "" };
  const [f, setF] = useState(blank);
  const [tried, setTried] = useState(false);
  const qc = useQueryClient();
  const photoInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (!open) return;
    setTried(false);
    setPhoto(player?.avatar ?? null);
    setF(player
      ? { name: player.name, email: player.email, whatsapp: (player.whatsapp ?? "").replace(/[^\d+]/g, ""), birthDate: player.birthDate ?? "", position: player.position ?? "none", isHost: player.isHost ? "host" : "player", alias: player.alias ?? "", gender: player.gender ?? "none", region: player.region ?? "", province: player.province ?? "", district: player.district ?? "", bio: player.bio ?? "" }
      : blank);
  }, [open, player?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const changePhoto = async (file?: File) => {
    if (!file || !player) return;
    setUploading(true);
    try {
      setPhoto(await uploadPlayerPhoto(player.id, file));
      void qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/api/admin/pichangas") || String(q.queryKey[0]).startsWith("/api/matches") });
      toast({ title: "Foto actualizada", variant: "success" });
    } catch (e) {
      toast({ variant: "destructive", title: "No pudimos subir la foto", description: e instanceof Error ? e.message : undefined });
    } finally {
      setUploading(false);
      if (photoInput.current) photoInput.current.value = "";
    }
  };

  const badName = f.name.trim().length < 2;
  const badEmail = !/^\S+@\S+\.\S+$/.test(f.email.trim());
  const dates = birthDateRange();
  const badAge = f.birthDate !== "" && (f.birthDate < dates.min || f.birthDate > dates.max);
  // WhatsApp: solo numeros (un "+" inicial opcional), PHONE_DIGITS.
  const badPhone = f.whatsapp !== "" && !new RegExp(`^\\+?\\d{${PHONE_DIGITS.min},${PHONE_DIGITS.max}}$`).test(f.whatsapp);
  const submit = () => {
    setTried(true);
    if (badName || badEmail || (!isHostProfile && badAge) || badPhone) return;
    onSubmit({
      name: f.name.trim(), email: f.email.trim(), whatsapp: f.whatsapp.trim() || null,
      ...(isHostProfile ? { isHost: f.isHost === "host" } : { birthDate: f.birthDate === "" ? null : f.birthDate, position: f.position === "none" ? null : f.position, alias: f.alias.trim() || null, gender: f.gender === "none" ? null : f.gender, region: f.region.trim() || null, province: f.province.trim() || null, district: f.district.trim() || null, bio: f.bio.trim() || null }),
    });
  };

  return (
    <AdminFormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={player ? `Editar ${noun}` : `Nuevo ${noun}`}
      testId="admin-player-form"
      onCancel={onClose}
      onSubmit={submit}
      submitLabel={saving ? "Guardando…" : player ? "Guardar cambios" : `Crear ${noun}`}
      saving={saving}
    >
      {player && actions && (
        <section className="flex flex-wrap gap-2" aria-label="Acciones de la cuenta">{actions}</section>
      )}
      <div className="flex items-center gap-4" data-testid="admin-player-photo">
        <UserAvatar name={f.name || "Jugador"} avatar={photo} size="xl" />
        <div className="space-y-1">
          <NightInput ref={photoInput} id="ap-photo" type="file" accept={IMAGE_ACCEPT} className="sr-only" data-testid="input-player-photo" onChange={(e) => void changePhoto(e.target.files?.[0])} />
          {player ? (
            <Button variant="secondary" onClick={() => photoInput.current?.click()} isLoading={uploading}><Camera className="size-icon-md" aria-hidden />{uploading ? "Subiendo…" : "Cambiar foto"}</Button>
          ) : (
            <p className="text-label text-night-muted">La foto se puede cambiar después de crear la cuenta.</p>
          )}
          {player && <p className="text-caption text-night-muted">JPG, PNG o WebP · máx. {IMAGE_SOURCE_MAX_MB} MB</p>}
        </div>
      </div>
      <AdminField label="Nombre" required htmlFor="ap-name" error={tried && badName && "Mínimo 2 caracteres."}>
        <AdminInput id="ap-name" value={f.name} maxLength={USER_NAME_MAX} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </AdminField>
      <AdminField label="Email" required htmlFor="ap-email" error={tried && badEmail && "Escribe un email válido."}>
        <AdminInput id="ap-email" type="email" value={f.email} maxLength={EMAIL_MAX} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </AdminField>
      <AdminField label="WhatsApp" optional htmlFor="ap-wa" error={tried && badPhone && "Solo números (6 a 15 dígitos), por ejemplo 51987654321."} hint={player ? undefined : "La cuenta se crea sin contraseña: el jugador la define al activarla."}>
        <AdminInput id="ap-wa" type="tel" inputMode="tel" value={f.whatsapp} maxLength={PHONE_DIGITS.max + 1} onChange={(e) => setF({ ...f, whatsapp: e.target.value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "") })} />
      </AdminField>
      {isHostProfile ? (
        <>
        <AdminField label="Perfil de anfitrión" htmlFor="ap-type" hint="Un anfitrión puede crear y organizar partidos. Es un perfil distinto al de jugador.">
          <AdminSelect id="ap-type" value={f.isHost} onChange={(e) => setF({ ...f, isHost: e.target.value })} options={[{ value: "host", label: "Activo" }, { value: "player", label: "Desactivado" }]} />
        </AdminField>
        </>
      ) : (
        <>
        <AdminField label="Fecha de nacimiento" optional htmlFor="ap-age" error={tried && badAge && `La edad debe estar entre ${PLAYER_AGE_MIN} y ${PLAYER_AGE_MAX} años.`}>
            <AdminInput id="ap-age" type="date" min={dates.min} max={dates.max} value={f.birthDate} onChange={(e) => setF({ ...f, birthDate: e.target.value })} />
        </AdminField>
        <AdminField label="Posición" optional htmlFor="ap-pos">
          <AdminSelect id="ap-pos" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} options={[{ value: "none", label: "Sin posición" }, ...POSITION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))]} />
        </AdminField>
        <AdminField label="Alias" optional htmlFor="ap-alias">
          <AdminInput id="ap-alias" value={f.alias} maxLength={ALIAS_MAX} onChange={(e) => setF({ ...f, alias: e.target.value })} />
        </AdminField>
        <AdminField label="Sexo" optional htmlFor="ap-sex">
          <AdminSelect id="ap-sex" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} options={[{ value: "none", label: "Sin especificar" }, ...SEX_OPTIONS.map((o) => ({ value: o.value, label: o.label }))]} />
        </AdminField>
        <AdminField label="Región" optional htmlFor="ap-region">
          <AdminInput id="ap-region" value={f.region} maxLength={GEO_NAME_MAX} onChange={(e) => setF({ ...f, region: e.target.value })} />
        </AdminField>
        <AdminField label="Provincia" optional htmlFor="ap-province">
          <AdminInput id="ap-province" value={f.province} maxLength={GEO_NAME_MAX} onChange={(e) => setF({ ...f, province: e.target.value })} />
        </AdminField>
        <AdminField label="Distrito" optional htmlFor="ap-district">
          <AdminInput id="ap-district" value={f.district} maxLength={GEO_NAME_MAX} onChange={(e) => setF({ ...f, district: e.target.value })} />
        </AdminField>
        <AdminField label="Bio" optional htmlFor="ap-bio">
          <AdminTextarea id="ap-bio" rows={4} maxLength={BIO_MAX} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        </AdminField>
        </>
      )}
    </AdminFormDialog>
  );
}

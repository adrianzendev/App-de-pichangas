import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { NightInput } from "@/components/pichangas/night-controls";
import { UserAvatar } from "@/components/ui/user-avatar";
import { toast } from "@/hooks/use-toast";
import { PLAYER_AGE_MAX, PLAYER_AGE_MIN, POSITION_OPTIONS, SEX_OPTIONS, SURFACE_LABEL, birthDateRange } from "@/lib/pichangas";
import { uploadPlayerPhoto, type AdminPlayer, type AdminPlayerInput, type AdminVenue, type AdminVenueInput } from "@/lib/admin-pichangas";
import { AdminButton, AdminField, AdminFormDialog, AdminInput, AdminSelect, AdminTextarea } from "@/components/pichangas/admin-ui";

const SURFACES = Object.entries(SURFACE_LABEL).map(([value, label]) => ({ value, label }));

// ───────────── Cancha ─────────────

interface VenueState { name: string; district: string; city: string; address: string; surface: string; pricePerHour: string; phone: string }
const EMPTY_VENUE: VenueState = { name: "", district: "", city: "Lima", address: "", surface: "grass_sintetico", pricePerHour: "", phone: "" };

interface VenueFormProps {
  open: boolean;
  /** null = cancha nueva. */
  venue: AdminVenue | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (d: AdminVenueInput) => void;
}

export function AdminVenueForm({ open, venue, saving, onClose, onSubmit }: VenueFormProps) {
  const [f, setF] = useState<VenueState>(EMPTY_VENUE);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!open) return;
    setTried(false);
    setF(venue ? {
      name: venue.name, district: venue.district, city: venue.city, address: venue.address ?? "", surface: venue.surface,
      pricePerHour: venue.pricePerHour ? String(Number(venue.pricePerHour)) : "", phone: venue.phone ?? "",
    } : EMPTY_VENUE);
  }, [open, venue?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof VenueState>(k: K, v: string) => setF((s) => ({ ...s, [k]: v }));
  const price = f.pricePerHour.trim() === "" ? null : Number(f.pricePerHour);
  const bad = {
    name: f.name.trim().length < 3,
    district: f.district.trim().length < 2,
    city: f.city.trim().length < 2,
    price: price !== null && !(price >= 0 && price <= 5000),
  };
  const submit = () => {
    setTried(true);
    if (Object.values(bad).some(Boolean)) return;
    onSubmit({
      name: f.name.trim(), district: f.district.trim(), city: f.city.trim(), address: f.address.trim() || null,
      surface: f.surface, pricePerHour: price, phone: f.phone.trim() || null,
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
      submitDisabled={saving}
    >
      <AdminField label="Nombre" htmlFor="av-name" error={tried && bad.name && "Mínimo 3 caracteres."}>
        <AdminInput id="av-name" value={f.name} maxLength={120} aria-invalid={tried && bad.name} onChange={(e) => set("name", e.target.value)} />
      </AdminField>
      <div className="grid grid-cols-2 gap-field-gap">
        <AdminField label="Distrito" htmlFor="av-district" error={tried && bad.district && "Indica el distrito."}>
          <AdminInput id="av-district" value={f.district} maxLength={80} aria-invalid={tried && bad.district} onChange={(e) => set("district", e.target.value)} />
        </AdminField>
        <AdminField label="Ciudad" htmlFor="av-city" error={tried && bad.city && "Indica la ciudad."}>
          <AdminInput id="av-city" value={f.city} maxLength={80} aria-invalid={tried && bad.city} onChange={(e) => set("city", e.target.value)} />
        </AdminField>
      </div>
      <AdminField label="Dirección (opcional)" htmlFor="av-address">
        <AdminInput id="av-address" value={f.address} maxLength={200} onChange={(e) => set("address", e.target.value)} />
      </AdminField>
      <div className="grid grid-cols-2 gap-field-gap">
        <AdminField label="Superficie" htmlFor="av-surface">
          <AdminSelect id="av-surface" options={SURFACES} value={f.surface} onChange={(e) => set("surface", e.target.value)} />
        </AdminField>
        <AdminField label="Por hora (S/)" htmlFor="av-price" error={tried && bad.price && "Entre 0 y 5000."}>
          <AdminInput id="av-price" type="number" inputMode="decimal" min={0} max={5000} value={f.pricePerHour} aria-invalid={tried && bad.price} onChange={(e) => set("pricePerHour", e.target.value)} />
        </AdminField>
      </div>
      <AdminField label="Teléfono (opcional)" htmlFor="av-phone">
        <AdminInput id="av-phone" type="tel" inputMode="tel" value={f.phone} maxLength={20} onChange={(e) => set("phone", e.target.value)} />
      </AdminField>
    </AdminFormDialog>
  );
}

// ───────────── Jugador ─────────────

interface PlayerFormProps {
  open: boolean;
  /** Perfil que se edita: "player" = datos de juego (ano de nacimiento, posicion); "host" = perfil de anfitrion. Son perfiles distintos: no se mezclan. */
  profile?: "player" | "host";
  /** null = jugador nuevo. */
  player: AdminPlayer | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (d: AdminPlayerInput) => void;
}

export function AdminPlayerForm({ open, profile = "player", player, saving, onClose, onSubmit }: PlayerFormProps) {
  const isHostProfile = profile === "host";
  const [f, setF] = useState({ name: "", email: "", whatsapp: "", birthDate: "", position: "none", isHost: "player", alias: "", gender: "none", region: "", province: "", district: "", bio: "" });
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
      : { name: "", email: "", whatsapp: "", birthDate: "", position: "none", isHost: "player", alias: "", gender: "none", region: "", province: "", district: "", bio: "" });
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
  // WhatsApp: solo numeros (un "+" inicial opcional), 6 a 15 digitos.
  const badPhone = f.whatsapp !== "" && !/^\+?\d{6,15}$/.test(f.whatsapp);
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
      title={isHostProfile ? (player ? "Editar anfitrión" : "Nuevo anfitrión") : (player ? "Editar jugador" : "Nuevo jugador")}
      testId="admin-player-form"
      onCancel={onClose}
      onSubmit={submit}
      submitLabel={saving ? "Guardando…" : player ? "Guardar cambios" : isHostProfile ? "Crear anfitrión" : "Crear jugador"}
      submitDisabled={saving}
    >
      <div className="flex items-center gap-4" data-testid="admin-player-photo">
        <UserAvatar name={f.name || "Jugador"} avatar={photo} size="xl" />
        <div className="space-y-1">
          <NightInput ref={photoInput} id="ap-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" data-testid="input-player-photo" onChange={(e) => void changePhoto(e.target.files?.[0])} />
          {player ? (
            <AdminButton onClick={() => photoInput.current?.click()} disabled={uploading}><Camera className="size-icon-md" aria-hidden />{uploading ? "Subiendo…" : "Cambiar foto"}</AdminButton>
          ) : (
            <p className="text-label text-night-muted">La foto se puede cambiar después de crear al jugador.</p>
          )}
          {player && <p className="text-caption text-night-muted">JPG, PNG o WebP · máx. 8 MB</p>}
        </div>
      </div>
      <AdminField label="Nombre" htmlFor="ap-name" error={tried && badName && "Mínimo 2 caracteres."}>
        <AdminInput id="ap-name" value={f.name} maxLength={80} aria-invalid={tried && badName} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </AdminField>
      <AdminField label="Correo" htmlFor="ap-email" error={tried && badEmail && "Escribe un correo válido."}>
        <AdminInput id="ap-email" type="email" value={f.email} maxLength={120} aria-invalid={tried && badEmail} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </AdminField>
      <AdminField label="WhatsApp (opcional)" htmlFor="ap-wa" error={tried && badPhone && "Solo números (6 a 15 dígitos), por ejemplo 51987654321."} hint={player ? undefined : "La cuenta se crea sin contraseña: el jugador la define al activarla."}>
        <AdminInput id="ap-wa" type="tel" inputMode="tel" value={f.whatsapp} maxLength={16} aria-invalid={tried && badPhone} onChange={(e) => setF({ ...f, whatsapp: e.target.value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "") })} />
      </AdminField>
      {isHostProfile ? (
        <>
        <AdminField label="Perfil de anfitrión" htmlFor="ap-type" hint="Un anfitrión puede crear y organizar partidos. Es un perfil distinto al de jugador.">
          <AdminSelect id="ap-type" value={f.isHost} onChange={(e) => setF({ ...f, isHost: e.target.value })} options={[{ value: "host", label: "Activo" }, { value: "player", label: "Desactivado" }]} />
        </AdminField>
        </>
      ) : (
        <>
        <AdminField label="Fecha de nacimiento (opcional)" htmlFor="ap-age" error={tried && badAge && `La edad debe estar entre ${PLAYER_AGE_MIN} y ${PLAYER_AGE_MAX} años.`}>
            <AdminInput id="ap-age" type="date" min={dates.min} max={dates.max} value={f.birthDate} aria-invalid={tried && badAge} onChange={(e) => setF({ ...f, birthDate: e.target.value })} />
        </AdminField>
        <AdminField label="Posición" htmlFor="ap-pos">
          <AdminSelect id="ap-pos" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} options={[{ value: "none", label: "Sin posición" }, ...POSITION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))]} />
        </AdminField>
        <AdminField label="Alias (opcional)" htmlFor="ap-alias">
          <AdminInput id="ap-alias" value={f.alias} maxLength={40} onChange={(e) => setF({ ...f, alias: e.target.value })} />
        </AdminField>
        <AdminField label="Sexo (opcional)" htmlFor="ap-sex">
          <AdminSelect id="ap-sex" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} options={[{ value: "none", label: "Sin especificar" }, ...SEX_OPTIONS.map((o) => ({ value: o.value, label: o.label }))]} />
        </AdminField>
        <AdminField label="Región (opcional)" htmlFor="ap-region">
          <AdminInput id="ap-region" value={f.region} maxLength={80} onChange={(e) => setF({ ...f, region: e.target.value })} />
        </AdminField>
        <AdminField label="Provincia (opcional)" htmlFor="ap-province">
          <AdminInput id="ap-province" value={f.province} maxLength={80} onChange={(e) => setF({ ...f, province: e.target.value })} />
        </AdminField>
        <AdminField label="Distrito (opcional)" htmlFor="ap-district">
          <AdminInput id="ap-district" value={f.district} maxLength={80} onChange={(e) => setF({ ...f, district: e.target.value })} />
        </AdminField>
        <AdminField label="Bio (opcional)" htmlFor="ap-bio">
          <AdminTextarea id="ap-bio" rows={4} maxLength={500} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        </AdminField>
        </>
      )}
    </AdminFormDialog>
  );
}

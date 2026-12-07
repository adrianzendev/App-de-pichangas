import { DEFAULT_COUNTRY } from "@shared/site";
import { CURRENT_USER_KEY, CURRENT_USER_PATH, invalidateMatches } from "@/lib/query-keys";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import { NightField, NightInput, NightTextarea } from "@/components/pichangas/night-controls";
import { NightHeading } from "@/components/pichangas/night-ui";
import { LoadError, NightSkeleton } from "@/components/pichangas/night-states";
import { GeoFields } from "@/components/pichangas/geo-fields";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCountries } from "@/hooks/use-countries";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { PLAYER_AGE_MAX, PLAYER_AGE_MIN, POSITION_OPTIONS, SEX_OPTIONS, birthDateRange, useHostProfile, usePlayerProfile, type PlayerGender, type PlayerPosition } from "@/lib/pichangas";
import { fmtLima } from "@/lib/date-format";
import { ALIAS_MAX, BIO_MAX, EMAIL_MAX, PHONE_DIGITS, USER_NAME_MAX } from "@shared/limits";
import { Button } from "@/components/ui/button";

/** Selector con el tema night (el de ui/select es blanco). */
const SELECT_CLASS = "border-night-border bg-night-lowest text-night-text hover:bg-night-low focus-visible:border-night-border focus-visible:ring-pitch";

function splitPhone(full: string, countries: { code: string; phoneCode?: string | null }[]) {
  const digits = full.replace(/[^\d+]/g, "");
  const match = countries.filter((c) => c.phoneCode && digits.startsWith(c.phoneCode)).sort((a, b) => b.phoneCode!.length - a.phoneCode!.length)[0];
  return match ? { country: match.code, number: digits.slice(match.phoneCode!.length) } : { country: DEFAULT_COUNTRY, number: digits.replace(/^\+/, "") };
}

/**
 * Perfil de jugador (nombre, correo, telefono, fecha de nacimiento, posicion...) o de anfitrion (nombre, correo, telefono y presentacion).
 * Son perfiles distintos: el de anfitrion no pide fecha de nacimiento ni posicion.
 * "(opcional)" marca lo que el guardado no exige (todo menos nombre y correo, que llevan asterisco); Region, Provincia y Distrito van sin la palabra por pedido expreso.
 * Sin el perfil cargado no se puede guardar (se pisarian los datos guardados con vacios).
 */
export function ProfileForm({ user, profile: kind = "player" }: { user: { id: string; name: string; email: string; whatsapp?: string | null }; profile?: "player" | "host" }) {
  const isHostProfile = kind === "host";
  const formRef = useRef<HTMLFormElement>(null);
  const { data: profile, isLoading } = usePlayerProfile();
  const { data: hostProfile, isLoading: hostLoading, isError: hostError, refetch: refetchHost, isRefetching: hostRefetching } = useHostProfile(isHostProfile);
  const ready = isHostProfile ? !!hostProfile : !!profile;
  const [bio, setBio] = useState(hostProfile?.bio ?? "");
  const [name, setName] = useState(user.name);
  const countries = useCountries().filter((c) => c.phoneCode);
  // El telefono se guarda junto (+51987654321): se separa en pais (prefijo mas largo que coincida) y numero.
  const initial = splitPhone(user.whatsapp ?? "", countries);
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [country, setCountry] = useState(initial.country);
  const [number, setNumber] = useState(initial.number);
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? "");
  const [position, setPosition] = useState<PlayerPosition | null>(profile?.position ?? null);
  // Datos personales opcionales del jugador.
  const [alias, setAlias] = useState(profile?.alias ?? "");
  const [gender, setGender] = useState<PlayerGender | null>(profile?.gender ?? null);
  const [region, setRegion] = useState(profile?.region ?? "");
  const [province, setProvince] = useState(profile?.province ?? "");
  const [district, setDistrict] = useState(profile?.district ?? "");
  const [playerBio, setPlayerBio] = useState(profile?.bio ?? "");
  const [submitted, setSubmitted] = useState(false);

  // Cuando llega el perfil guardado, se rellena el formulario.
  useEffect(() => { if (hostProfile) setBio(hostProfile.bio ?? ""); }, [hostProfile]);
  useEffect(() => {
    if (!profile) return;
    setBirthDate(profile.birthDate ?? "");
    setPosition(profile.position);
    setAlias(profile.alias ?? "");
    setGender(profile.gender);
    setRegion(profile.region ?? "");
    setProvince(profile.province ?? "");
    setDistrict(profile.district ?? "");
    setPlayerBio(profile.bio ?? "");
  }, [profile]);

  // Telefono: opcional; solo digitos, contando el prefijo del pais (PHONE_DIGITS).
  const dial = countries.find((c) => c.code === country)?.phoneCode ?? "";
  const phone = number.trim() === "" ? "" : `${dial}${number.replace(/\D/g, "")}`;
  const phoneDigits = phone.replace(/\D/g, "");
  const phoneError = number.trim() !== "" && (!/^[\d\s-]+$/.test(number.trim()) || phoneDigits.length < PHONE_DIGITS.min || phoneDigits.length > PHONE_DIGITS.max)
    ? `Escribe un teléfono válido (${PHONE_DIGITS.min} a ${PHONE_DIGITS.max} dígitos).`
    : null;
  const dates = birthDateRange();
  const dateValue = birthDate === "" ? null : birthDate;
  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();
  const emailError = emailChanged && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Escribe un email válido." : null;
  const passwordError = emailChanged && !currentPassword ? "Escribe tu contraseña actual para cambiar el email." : null;
  // Un WhatsApp guardado sin numero (solo el prefijo, o texto basura) el formulario lo muestra vacio: cuenta como "sin telefono", no como un cambio.
  const savedPhone = splitPhone(user.whatsapp ?? "", countries).number === "" ? "" : (user.whatsapp ?? "");
  const dirty =
    name.trim() !== user.name ||
    emailChanged ||
    phone !== savedPhone ||
    (isHostProfile ? bio.trim() !== (hostProfile?.bio ?? "") : dateValue !== (profile?.birthDate ?? null) || position !== (profile?.position ?? null) ||
      alias.trim() !== (profile?.alias ?? "") || gender !== (profile?.gender ?? null) || region.trim() !== (profile?.region ?? "") ||
      province.trim() !== (profile?.province ?? "") || district.trim() !== (profile?.district ?? "") || playerBio.trim() !== (profile?.bio ?? ""));
  const nameError = name.trim() === "" ? "Escribe tu nombre." : null;
  const ageError = dateValue !== null && (dateValue < dates.min || dateValue > dates.max)
    ? `La edad debe estar entre ${PLAYER_AGE_MIN} y ${PLAYER_AGE_MAX} años.`
    : null;

  const save = useMutation({
    mutationFn: async () => {
      if (emailChanged) await apiRequest("POST", "/api/user/change-email", { newEmail: email.trim(), currentPassword });
      const userUpdates: Record<string, string> = {};
      if (name.trim() !== user.name) userUpdates.name = name.trim();
      if (phone !== (user.whatsapp ?? "")) userUpdates.whatsapp = phone;
      if (Object.keys(userUpdates).length > 0) await apiRequest("PUT", CURRENT_USER_PATH, userUpdates);
      if (isHostProfile) await apiRequest("PUT", "/api/host/profile", { bio: bio.trim() || null });
      else await apiRequest("PUT", "/api/player/profile", { birthDate: dateValue, position, alias: alias.trim() || null, gender, region: region.trim() || null, province: province.trim() || null, district: district.trim() || null, bio: playerBio.trim() || null });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
      void queryClient.invalidateQueries({ queryKey: ["/api/player/profile"] });
      void queryClient.invalidateQueries({ queryKey: ["/api/host/profile"] });
      void invalidateMatches(queryClient);
      setCurrentPassword("");
      toast({ title: "Perfil actualizado", variant: "success" });
    },
    onError: (e) => toast({ variant: "destructive", title: "No pudimos guardar tu perfil", description: e instanceof Error ? e.message : undefined }),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    // Los errores se pintan en el mismo render y el foco va al primer campo con error.
    flushSync(() => setSubmitted(true));
    if (nameError || (!isHostProfile && ageError) || phoneError || emailError || passwordError) {
      formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
      return;
    }
    save.mutate();
  };

  if (isHostProfile && hostLoading) {
    return (
      <div className="space-y-field-gap" aria-busy="true" aria-live="polite">
        <span className="sr-only">Cargando tu perfil…</span>
        {[0, 1, 2, 3].map((i) => <NightSkeleton key={i} className="h-field w-full rounded-control" />)}
      </div>
    );
  }
  if (isHostProfile && (hostError || !hostProfile)) {
    return <LoadError title="No pudimos cargar tu perfil" onRetry={() => void refetchHost()} retrying={hostRefetching} />;
  }

  const saveReason = !ready ? "Cargando tu perfil…" : !dirty ? "No hay cambios por guardar." : null;
  const saveReasonId = "profile-save-reason";

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-field-gap" aria-label="Editar cuenta" aria-busy={isLoading}>
      <NightHeading level={2}>Tus datos</NightHeading>

      <NightField label="Nombre" required error={submitted && nameError}>
        {(c) => <NightInput {...c} value={name} onChange={(e) => setName(e.target.value)} maxLength={USER_NAME_MAX} autoComplete="name" />}
      </NightField>

      {!isHostProfile && (
        <NightField label="Alias" optional>
          {(c) => <NightInput {...c} value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={ALIAS_MAX} placeholder="Cómo te dicen en la cancha" />}
        </NightField>
      )}

      <NightField label="Email" required error={submitted && emailError}>
        {(c) => <NightInput {...c} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={EMAIL_MAX} />}
      </NightField>

      {emailChanged && (
        <NightField label="Contraseña actual" required error={submitted && passwordError}>
          {(c) => <NightInput {...c} type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />}
        </NightField>
      )}

      <NightField label="Teléfono" optional error={submitted && phoneError}>
        {(c) => (
          <div className="flex gap-3">
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger aria-label="País del teléfono" className={cn("w-28 shrink-0 px-3", SELECT_CLASS)}><SelectValue>{dial}</SelectValue></SelectTrigger>
              <SelectContent>
                {countries.map((k) => <SelectItem key={k.code} value={k.code}>{k.name} ({k.phoneCode})</SelectItem>)}
              </SelectContent>
            </Select>
            <NightInput {...c} className="min-w-0 flex-1" type="tel" inputMode="tel" autoComplete="tel-national" value={number} onChange={(e) => setNumber(e.target.value)} maxLength={PHONE_DIGITS.max} placeholder="987 654 321" />
          </div>
        )}
      </NightField>

      {isHostProfile ? (
        <>
          <NightField label="Presentación" optional hint={`Se muestra en el detalle de tus partidos. ${bio.length}/${BIO_MAX}`}>
            {(c) => <NightTextarea {...c} rows={5} maxLength={BIO_MAX} value={bio} placeholder="Cuéntales a los jugadores quién eres, cómo organizas tus partidos y qué pueden esperar." onChange={(e) => setBio(e.target.value)} />}
          </NightField>
          {hostProfile?.hostSince && <p className="text-caption text-night-muted">Anfitrión desde {fmtLima(hostProfile.hostSince, { month: "long", year: "numeric" })}.</p>}
        </>
      ) : (
        <>
          <NightField label="Fecha de nacimiento" optional error={submitted && ageError}>
            {(c) => <NightInput {...c} type="date" min={dates.min} max={dates.max} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />}
          </NightField>

          <NightField label="Posición" optional>
            {({ id }) => (
              <Select value={position ?? "none"} onValueChange={(v) => setPosition(v === "none" ? null : (v as PlayerPosition))}>
                <SelectTrigger id={id} className={SELECT_CLASS}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin posición</SelectItem>
                  {POSITION_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </NightField>

          <NightField label="Sexo" optional>
            {({ id }) => (
              <Select value={gender ?? "none"} onValueChange={(v) => setGender(v === "none" ? null : (v as PlayerGender))}>
                <SelectTrigger id={id} className={SELECT_CLASS}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Prefiero no decirlo</SelectItem>
                  {SEX_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </NightField>

          {/* Region, provincia y distrito: sin "(opcional)" por pedido expreso; Provincia y Distrito quedan deshabilitados hasta elegir el nivel superior. */}
          <GeoFields region={region} province={province} district={district} onRegionChange={setRegion} onProvinceChange={setProvince} onDistrictChange={setDistrict} />

          <NightField label="Bio" optional hint={`${playerBio.length}/${BIO_MAX}`}>
            {(c) => <NightTextarea {...c} rows={4} maxLength={BIO_MAX} value={playerBio} placeholder="Cuéntanos de ti: con qué equipo juegas, cuánto tiempo llevas, qué te gusta del fútbol…" onChange={(e) => setPlayerBio(e.target.value)} />}
          </NightField>
        </>
      )}

      <div className="space-y-2">
        <Button type="submit" className="w-full" disabled={!ready || !dirty} isLoading={save.isPending} aria-describedby={saveReason ? saveReasonId : undefined}>
          {save.isPending ? "Guardando…" : "Guardar cambios"}
        </Button>
        {saveReason && !save.isPending && <p id={saveReasonId} className="text-center text-caption text-night-muted">{saveReason}</p>}
      </div>
    </form>
  );
}

import { useEffect, useState } from "react";
import { TicketBox } from "@/components/pichangas/ticket-box";
import { NightField, NightInput } from "@/components/pichangas/night-controls";
import { PitchButton } from "@/components/pichangas/night-ui";
import { GUEST_NAME_MAX, cleanGuestNames } from "@/lib/guest-names";
import { pluralizeEs } from "@/lib/pluralize";

interface GuestNamesEditorProps {
  /** Cuantos acompañantes tiene la inscripcion. */
  count: number;
  /** Nombres ya guardados (pueden faltar algunos). */
  saved?: string[];
  saving?: boolean;
  onSave: (names: string[]) => void;
}

// Contenedor del pase con un campo por acompañante: se editan y se guardan ahi mismo.
export function GuestNamesEditor({ count, saved, saving, onSave }: GuestNamesEditorProps) {
  const fromSaved = () => Array.from({ length: count }, (_, i) => saved?.[i] ?? "");
  const [names, setNames] = useState<string[]>(fromSaved);
  useEffect(() => { setNames(fromSaved()); }, [count, saved?.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = names.some((n, i) => n.trim() !== (saved?.[i] ?? "").trim());
  const title = pluralizeEs(count, "Acompañante");

  return (
    <TicketBox
      as="form"
      aria-label={title}
      label={title}
      className="space-y-field-gap"
      onSubmit={(e) => { e.preventDefault(); if (dirty) onSave(cleanGuestNames(names)); }}
    >
      {names.map((name, i) => (
        <NightField key={i} label={pluralizeEs(count, "Nombre del acompañante", `Acompañante ${i + 1}`)} optional>
          {(control) => (
            <NightInput
              {...control}
              value={name}
              maxLength={GUEST_NAME_MAX}
              autoComplete="off"
              placeholder="Nombre y apellido"
              onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
            />
          )}
        </NightField>
      ))}
      {dirty && (
        <PitchButton type="submit" className="w-full" isLoading={saving}>
          {saving ? "Guardando…" : "Guardar nombres"}
        </PitchButton>
      )}
    </TicketBox>
  );
}

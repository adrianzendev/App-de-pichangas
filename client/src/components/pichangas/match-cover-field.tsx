import { useRef, useState } from "react";
import { AttachField } from "@/components/ui/attach-field";
import { NightBadge, PitchButton } from "@/components/pichangas/night-ui";
import { toast } from "@/hooks/use-toast";
import { uploadMatchCover } from "@/lib/admin-pichangas";
import { IMAGE_ACCEPT, MATCH_COVERS_MAX } from "@shared/limits";

// Portadas de un partido: sube varias fotos, la primera es la principal. Se usa en el formulario del admin y del host.
export function MatchCoverField({ id, value, onChange }: { /** Id del selector de archivos: la etiqueta del campo apunta a el. */ id?: string; value: string[]; onChange: (urls: string[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    let next = value;
    for (const file of Array.from(files)) {
      if (next.length >= MATCH_COVERS_MAX) { toast({ title: `Máximo ${MATCH_COVERS_MAX} portadas` }); break; }
      try {
        next = [...next, await uploadMatchCover(file)];
        onChange(next);
      } catch (e) {
        toast({ variant: "destructive", title: "No pudimos subir la foto", description: e instanceof Error ? e.message : undefined });
      }
    }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const makeMain = (i: number) => onChange([value[i], ...value.filter((_, k) => k !== i)]);

  return (
    <div className="space-y-2" aria-busy={uploading || undefined}>
      {value.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {value.map((url, i) => (
            <li key={url} className="space-y-2">
              <div className="relative aspect-video overflow-hidden rounded-thumb bg-night-high">
                <img src={url} alt={`Portada ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                {i === 0 && <NightBadge tone="accent" size="sm" className="absolute left-2 top-2">Principal</NightBadge>}
              </div>
              <div className="flex gap-2">
                {i > 0 && <PitchButton variant="secondary" className="h-10 px-4 text-label" aria-label={`Usar la portada ${i + 1} como principal`} onClick={() => makeMain(i)}>Principal</PitchButton>}
                <PitchButton variant="danger" className="h-10 px-4 text-label" aria-label={`Quitar la portada ${i + 1}`} onClick={() => onChange(value.filter((_, k) => k !== i))}>Quitar</PitchButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      <input id={id} ref={inputRef} type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" onChange={(e) => void onFiles(e.target.files)} />
      {value.length < MATCH_COVERS_MAX && (
        <AttachField onClick={() => { if (!uploading) inputRef.current?.click(); }}>
          {uploading ? "Subiendo…" : value.length === 0 ? "Agregar portadas" : "Agregar más"}
        </AttachField>
      )}
    </div>
  );
}

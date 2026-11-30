import { useId, useMemo } from "react";
import { Combobox } from "@/components/ui/combobox";
import { PERU_DEPARTMENTS, PERU_DISTRICTS, PERU_PROVINCES } from "@shared/peru-geo";

const FIELD_LABEL = "text-label font-bold text-night-muted";
const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const toOptions = (rows: readonly (readonly [string, string])[]) => rows.map(([, name]) => ({ value: name, label: name }));
/** Codigo (ubigeo) del primer elemento cuyo nombre coincide, sin importar tildes ni mayusculas. Un nombre guardado a mano que no existe da "". */
const codeOf = (rows: readonly (readonly [string, string])[], name: string) => rows.find(([, n]) => norm(n) === norm(name))?.[0] ?? "";

interface GeoFieldsProps {
  region: string;
  province: string;
  district: string;
  onRegionChange: (value: string) => void;
  onProvinceChange: (value: string) => void;
  onDistrictChange: (value: string) => void;
}

/** Region > provincia > distrito del Peru (ubigeo INEI): cada lista depende de la anterior y al cambiar un nivel se vacian los de abajo. */
export function GeoFields({ region, province, district, onRegionChange, onProvinceChange, onDistrictChange }: GeoFieldsProps) {
  const regionId = useId();
  const provinceId = useId();
  const districtId = useId();

  // Lista completa del Peru: lo que elige el jugador es SU ubicacion y no depende de las zonas activas del panel Geografia.
  const regionCode = codeOf(PERU_DEPARTMENTS, region);
  const provinces = useMemo(() => PERU_PROVINCES.filter(([c]) => regionCode && c.startsWith(regionCode)), [regionCode]);
  const provinceCode = codeOf(provinces, province);
  const districts = useMemo(() => PERU_DISTRICTS.filter(([c]) => provinceCode && c.startsWith(provinceCode)), [provinceCode]);

  return (
    <>
      <div className="space-y-2">
        <label htmlFor={regionId} className={FIELD_LABEL}>Región</label>
        <Combobox
          id={regionId}
          options={toOptions(PERU_DEPARTMENTS)}
          value={PERU_DEPARTMENTS.find(([c]) => c === regionCode)?.[1] ?? ""}
          onValueChange={(v) => { onRegionChange(v); onProvinceChange(""); onDistrictChange(""); }}
          searchPlaceholder="Ej. Cusco"
          emptyMessage="No hay una región con ese nombre."
        />
      </div>

      <div className="space-y-2">
        <label htmlFor={provinceId} className={FIELD_LABEL}>Provincia</label>
        <Combobox
          key={regionCode}
          id={provinceId}
          options={toOptions(provinces)}
          value={provinces.find(([c]) => c === provinceCode)?.[1] ?? ""}
          onValueChange={(v) => { onProvinceChange(v); onDistrictChange(""); }}
          searchPlaceholder={regionCode ? "Ej. Cusco" : "Elige primero la región"}
          emptyMessage={regionCode ? "No hay una provincia con ese nombre." : "Elige primero la región."}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor={districtId} className={FIELD_LABEL}>Distrito</label>
        <Combobox
          key={provinceCode}
          id={districtId}
          options={toOptions(districts)}
          value={districts.find(([, n]) => norm(n) === norm(district))?.[1] ?? ""}
          onValueChange={onDistrictChange}
          searchPlaceholder={provinceCode ? "Ej. San Jerónimo" : "Elige primero la provincia"}
          emptyMessage={provinceCode ? "No hay un distrito con ese nombre." : "Elige primero la provincia."}
        />
      </div>
    </>
  );
}

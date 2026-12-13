import { useQuery } from "@tanstack/react-query";

export interface CountryInfo {
  code: string;
  name: string;
  flag?: string | null;
  phoneCode?: string | null;
  isActive?: boolean | null;
}

// Paises soportados: respaldo local cuando /api/countries no responde.
const fallbackCountries: CountryInfo[] = [
  { code: "PE", name: "Perú", flag: "🇵🇪", phoneCode: "+51" },
  { code: "CO", name: "Colombia", flag: "🇨🇴", phoneCode: "+57" },
  { code: "MX", name: "México", flag: "🇲🇽", phoneCode: "+52" },
  { code: "AR", name: "Argentina", flag: "🇦🇷", phoneCode: "+54" },
  { code: "CL", name: "Chile", flag: "🇨🇱", phoneCode: "+56" },
  { code: "EC", name: "Ecuador", flag: "🇪🇨", phoneCode: "+593" },
  { code: "ES", name: "España", flag: "🇪🇸", phoneCode: "+34" },
];

export const isActiveCountry = (c: CountryInfo) => c.isActive === undefined || c.isActive === true;

// Paises activos de /api/countries; si la API no responde o viene vacia, la lista local.
export function useCountries(enabled = true): CountryInfo[] {
  const { data } = useQuery<CountryInfo[]>({ queryKey: ["/api/countries"], enabled });
  return (data?.length ? data : fallbackCountries).filter(isActiveCountry);
}

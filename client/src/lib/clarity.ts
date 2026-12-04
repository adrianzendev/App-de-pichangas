// Microsoft Clarity: no graba el panel de admin ni las cuentas internas de prueba.
import { ADMIN_ROUTES } from "@/lib/routes";

// Sin ID, Clarity queda en pausa.
const CLARITY_ID: string = import.meta.env.VITE_CLARITY_ID ?? "";

// Cuentas internas extra (lista separada por comas). Va en el entorno: el repositorio es publico.
const EXCLUDED_EMAILS = new Set(
  String(import.meta.env.VITE_CLARITY_EXCLUDED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
);

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
const clarityWindow = () => window as unknown as { clarity?: ClarityFn };

const ADMIN_PREFIXES = [ADMIN_ROUTES.overview, "/admin"];
export const isAdminPath = (path: string) => ADMIN_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

const isExcluded = (email: string | null | undefined) => !!email && EXCLUDED_EMAILS.has(email.trim().toLowerCase());

// Cancela la sesion si Clarity ya estaba cargado; si no lo estaba, no hace nada (y no lo carga).
export function ignoreClarity() {
  clarityWindow().clarity?.("upgrade", "ignore");
}

// Llamar con el usuario ya resuelto (email = null si es anonimo). Idempotente.
export function syncClarity(email: string | null | undefined, path: string, userType?: string) {
  if (!import.meta.env.PROD || !CLARITY_ID) return;
  if (userType === "admin" || userType === "agent" || isExcluded(email) || isAdminPath(path)) return ignoreClarity();
  const w = clarityWindow();
  if (w.clarity) return; // ya cargado
  w.clarity = function (...args: unknown[]) {
    (w.clarity!.q = w.clarity!.q || []).push(args);
  };
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.clarity.ms/tag/" + CLARITY_ID;
  document.head.appendChild(s);
}

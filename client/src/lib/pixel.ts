// Meta Pixel con consentimiento: no se carga nada hasta que la persona acepta (banner en components/ui/consent-banner.tsx).
// Sin ID, el Pixel queda en pausa.
const PIXEL_ID: string = import.meta.env.VITE_META_PIXEL_ID ?? "";
/** Hay alguna analitica configurada: sin ninguna no se pide consentimiento. */
export const ANALYTICS_ENABLED = !!(PIXEL_ID || import.meta.env.VITE_CLARITY_ID);
const KEY = "analytics-consent";
const EVENT = "analytics-consent-change";

export type Consent = "granted" | "denied" | null;

export function getConsent(): Consent {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function setConsent(value: "granted" | "denied") {
  try { localStorage.setItem(KEY, value); } catch { /* sin almacenamiento: vale para esta sesion */ }
  if (value === "granted") loadPixel();
  window.dispatchEvent(new CustomEvent(EVENT, { detail: value }));
}

/** Avisa cuando cambia el consentimiento (para Clarity y el banner). Devuelve la funcion para dejar de escuchar. */
export function onConsentChange(fn: (c: Consent) => void) {
  const handler = () => fn(getConsent());
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

let loaded = false;

/** Inyecta fbevents.js y dispara el PageView inicial. Idempotente; no hace nada sin consentimiento. */
export function loadPixel() {
  if (!PIXEL_ID || loaded || getConsent() !== "granted" || typeof window === "undefined") return;
  loaded = true;
  const w = window as any;
  if (!w.fbq) {
    const n: any = (w.fbq = function (...args: unknown[]) {
      n.callMethod ? n.callMethod.apply(n, args) : n.queue.push(args);
    });
    if (!w._fbq) w._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  }
  w.fbq("init", PIXEL_ID);
  w.fbq("track", "PageView");
}

export function trackEvent(name: string, params?: Record<string, unknown>) {
  try {
    if (getConsent() === "granted" && typeof (window as any).fbq === "function") {
      (window as any).fbq("track", name, params);
    }
  } catch { /* el seguimiento nunca debe romper la app */ }
}

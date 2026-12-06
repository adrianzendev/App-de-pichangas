// Dominio publico de la app: unica fuente. Cada entorno puede pisarlo (VITE_SITE_URL en el cliente; APP_URL y EMAIL_FROM
// en el servidor).
export const SITE_HOST = "pichanguito.com";
export const SITE_URL = `https://${SITE_HOST}`;
// WhatsApp de soporte (y Yape del admin), con codigo de pais y sin signos.
export const SUPPORT_PHONE = "51935436864";
// Pais y moneda por defecto (ISO).
export const DEFAULT_COUNTRY = "PE";
export const DEFAULT_CURRENCY = "PEN";
export const NOREPLY_EMAIL = `noreply@${SITE_HOST}`;

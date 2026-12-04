import { Resend } from 'resend';
import { sideEffectsEnabled } from './side-effects';
import { NOREPLY_EMAIL, SITE_URL } from '@shared/site';

const BASE_URL = (process.env.APP_URL?.trim() || process.env.VITE_SITE_URL?.trim() || SITE_URL).replace(/\/+$/, '');
const FROM = process.env.EMAIL_FROM || `Pichanguito <${NOREPLY_EMAIL}>`;

// Tokens resueltos del sistema de diseño (client/src/index.css) — email no
// lee var(--...), hay que hardcodear el valor final.
const BRAND = '#FFD60A';        // --brand: relleno del boton (accion principal)
const BRAND_ON = '#1C1C1C';     // --brand-on: texto sobre el boton (14:1)
const TEXT = '#1C1C1C';         // --gray-900 / --card-foreground
const TEXT_MUTED = '#616161';   // --gray-700 / --muted-foreground
const BORDER = '#EDEDED';       // --gray-200 / --border
const CANVAS = '#F5F5F5';       // --gray-100 / --color-background
const FONT_BODY = `'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
const FONT_DISPLAY = FONT_BODY;
// En dev, apuntar al propio dev server — BASE_URL (prod) todavia no tiene
// los archivos hasta el proximo deploy, rompe el logo en /dev/email-preview.
const ASSET_BASE = process.env.NODE_ENV === 'production'
  ? BASE_URL
  : `http://localhost:${process.env.PORT || '5000'}`;
const LOGO_URL = `${ASSET_BASE}/logo-email.png`;

// Hoja blanca sobre fondo gris con el logo arriba y un unico boton amarillo (la accion principal).
function BaseEmailLayout(title: string, body: string, buttonLabel: string, buttonUrl: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${CANVAS};font-family:${FONT_BODY};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CANVAS};padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden;">
        <tr>
          <td style="padding:28px 24px 0;">
            <a href="${BASE_URL}"><img src="${LOGO_URL}" alt="Pichanguito" width="120" style="display:block;border:0;height:auto;margin:0;"></a>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 24px 8px;">
            <h1 style="margin:0 0 8px;font-size:24px;line-height:1.25;font-weight:700;font-family:${FONT_DISPLAY};color:${TEXT};">${title}</h1>
            <p style="margin:0;font-size:16px;line-height:1.6;color:${TEXT_MUTED};">${body}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:24px;">
            <a href="${buttonUrl}"
               style="display:block;text-align:center;background:${BRAND};color:${BRAND_ON};text-decoration:none;font-size:16px;font-weight:700;padding:14px 24px;border-radius:24px;">
              ${buttonLabel}
            </a>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 24px;border-top:1px solid ${BORDER};">
            <p style="margin:0;font-size:12px;line-height:1.5;color:${TEXT_MUTED};">
              Este correo fue enviado automáticamente por Pichanguito. Por favor no respondas a este mensaje.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  if (!sideEffectsEnabled) {
    console.log('[EMAIL] side effects off (not production) — skipping email to', to);
    return;
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[EMAIL] RESEND_API_KEY not set — skipping email to', to);
    return;
  }
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({ from: FROM, to, subject, html });
  if (error) throw new Error(`Resend error: ${error.message}`);
}

// Textos de la bienvenida: un solo origen para el envio real y la vista previa de desarrollo.
const welcomeEmail = (name: string) => BaseEmailLayout(
  `¡Hola ${name}, ya eres parte de Pichanguito!`,
  'Encuentra tu pichanga: elige cancha y horario, anótate al partido y muestra tu entrada en la puerta.',
  'Buscar partidos',
  `${BASE_URL}/play`
);

// ── 0. Bienvenida → jugador nuevo ────────────────────────────────────────────
export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  await sendEmail(to, `¡Bienvenido a Pichanguito, ${name}!`, welcomeEmail(name));
}

// ── Definir o restablecer contrasena (enlace de activacion de un solo uso) ───────────────────────────────────
// `kind`: "new" = cuenta creada por el administrador; "reset" = la persona pidio definir/restablecer su contrasena.
// El token va en la URL (nunca se guarda en claro: la base solo tiene su SHA-256) y vence a las 24 h.
export async function sendActivationEmail(to: string, name: string, token: string, kind: 'new' | 'reset'): Promise<void> {
  const link = `${ASSET_BASE}/activate-account?token=${token}`;
  const isNew = kind === 'new';
  const subject = isNew ? 'Activa tu cuenta de Pichanguito' : 'Restablece tu contraseña de Pichanguito';
  const html = BaseEmailLayout(
    isNew ? `Hola ${name}, activa tu cuenta` : `Hola ${name}, restablece tu contraseña`,
    (isNew
      ? 'Se creó una cuenta para ti en Pichanguito. Elige tu propia contraseña para entrar.'
      : 'Recibimos una solicitud para restablecer la contraseña de tu cuenta.') +
      ' El enlace sirve una sola vez y vence en 24 horas. Si no lo pediste, ignora este correo: tu cuenta sigue igual.',
    isNew ? 'Activar mi cuenta' : 'Restablecer mi contraseña',
    link
  );
  await sendEmail(to, subject, html);
}

// ── Preview dev-only (server/routes.ts monta /dev/email-preview) ─────────────
// Mismos textos que cada correo de arriba, con datos de ejemplo — no envia
// nada, solo devuelve el HTML para revisar el diseño en el navegador.
export const EMAIL_PREVIEWS: Record<string, { label: string; html: () => string }> = {
  welcome: {
    label: 'Bienvenida (jugador nuevo)',
    html: () => welcomeEmail('Juan'),
  },
  'activation-new': {
    label: 'Activar cuenta (creada por el admin)',
    html: () => BaseEmailLayout(
      'Hola Juan, activa tu cuenta',
      'Se creó una cuenta para ti en Pichanguito. Elige tu propia contraseña para entrar. El enlace sirve una sola vez y vence en 24 horas. Si no lo pediste, ignora este correo: tu cuenta sigue igual.',
      'Activar mi cuenta',
      `${ASSET_BASE}/activate-account?token=demo`
    ),
  },
  'activation-reset': {
    label: 'Restablecer contraseña',
    html: () => BaseEmailLayout(
      'Hola Juan, restablece tu contraseña',
      'Recibimos una solicitud para restablecer la contraseña de tu cuenta. El enlace sirve una sola vez y vence en 24 horas. Si no lo pediste, ignora este correo: tu cuenta sigue igual.',
      'Restablecer mi contraseña',
      `${ASSET_BASE}/activate-account?token=demo`
    ),
  },
};

// Reglas de campos/banner (CLAUDE.md "Campos de formulario" y "Banner + hoja") para archivos YA migrados.
// El resto del repo aun tiene deuda: al migrar una pantalla, agregarla a SCOPE.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { walkFiles } from "./_lib.mjs";

const SCOPE = [
  "client/src/components/pichangas",
  "client/src/components/publish",
  "client/src/components/ui/input.tsx",
  "client/src/components/ui/select.tsx",
  "client/src/components/ui/combobox.tsx",
  "client/src/components/ui/datetime-field.tsx",
  "client/src/components/ui/list-screen.tsx",
  "client/src/components/profile",
  "client/src/components/auth",
  "client/src/components/ui/presence-indicator.tsx",
  "client/src/pages/login.tsx",
  "client/src/pages/not-found.tsx",
  "client/src/pages/register.tsx",
  "client/src/pages/forgot-password.tsx",
  "client/src/pages/reset-password.tsx",
  "client/src/pages/activate-account.tsx",
  "client/index.html",
  "client/src/components/ui/pwa-install-banner.tsx",
  "client/src/components/modals/push-notification-modal.tsx",
  "client/src/pages/auth-callback.tsx",
  "client/src/components/ui/chip.tsx",
  "client/src/components/ui/toast.tsx",
  "client/src/components/ui/toaster.tsx",
  "client/src/components/account",
  "client/src/components/layout/profile-menu-button.tsx",
  "client/src/components/ui/user-profile-selector.tsx",
  "client/src/components/ErrorBoundary.tsx",
  "client/src/pages/play.tsx",
  "client/src/pages/admin-play.tsx",
  "client/src/pages/landing.tsx",
  "client/src/pages/legal.tsx",
  "client/src/pages/delete-account.tsx",
];
const RULES = [
  [/role=.*alert.*text-error-fg|text-error-fg.*role=.*alert/, "error a mano: usar FieldError (ui/field-error.tsx)"],
  [/placeholder:text-gray-\d+/, "placeholder: usar el token (ya viene de input/textarea)"],
  [/(?<![\w-])text-gray-500(?![\w-])/, "text-gray-500: usar text-gray-700 o text-muted"],
  [/coral-\d+/, "coral-*: usar error-bg/error-fg"],
  [/(?<![\w-])text-destructive(?![\w-])/, "text-destructive: usar text-error-fg"],
  [/(?<![\w-])(?:border|bg|text|ring|fill|stroke|from|to|via)-(?:green|emerald|coral|yellow|blue)-\d+/, "color del sistema anterior (verde/coral/amarillo/azul): usar primary-N (morado) o los estados success/warning/error/info"],
  [/(?<![\w-])border-(?:primary|success)(?![\w-])/, "border-primary/success: usar border-field o primary-N"],
  [/(?<![\w-])!(?:rounded|h|min-h|border)-/, "override !rounded/!h/!border: el campo ya trae su estilo"],
  [/mix-blend-multiply/, "mix-blend-multiply: recortar la imagen a alfa"],
  [/modal-overlay/, "modal-overlay: usar Dialog/AlertDialog (focus trap, Escape, role=dialog)"],
  [/(?<![\w-])dark:/, "dark:: no hay modo oscuro (un solo tema claro; ver CLAUDE.md > Reglas de diseno vigentes)"],
  [/type=["']datetime-local["']/, "datetime-local nativo: usar DateTimeField (ui/datetime-field.tsx)"],
  [/(?<![\w:-])px-4(?![\w-]).*(?<![\w-])sm:px-6(?![\w-])/, "margen suelto px-4 sm:px-6: usar px-page-h"],
  [/user-scalable=no|maximum-scale=1(?![\d.])/, "viewport: no bloquear el zoom (WCAG 1.4.4)"],
  [/style=\{\{\s*maxWidth/, "style maxWidth: usar max-w-content / max-w-container (o Container)"],
  [/[=!]==? ?1 ?\? ?['"`]/, "plural a mano: usar pluralizeEs (lib/pluralize.ts)"],
  [/[A-Za-zá-úñÁ-Ú]\.\.\.(?=["'`<}])/, "puntos suspensivos: usar … (un solo caracter)"],
  [/animate-pulse.*bg-gray-\d+|bg-gray-\d+.*animate-pulse/, "skeleton a mano: usar Skeleton (ui/skeleton.tsx)"],
  [/(?<![\w-])(?:bg-white|bg-card)(?![\w/-]).*hover:bg-gray-100|hover:bg-gray-100.*(?<![\w-])(?:bg-white|bg-card)(?![\w/-])/, "hover sobre superficie blanca: usar hover:bg-gray-50"],
];

// Una ruta de SCOPE que ya no existe (archivo o carpeta borrada) se ignora en vez de romper el chequeo.
const files = (p) => (existsSync(p) ? walkFiles(p, /.(tsx?|css)$/) : []);
let bad = 0;
// <label> sin htmlFor que no envuelve el campo: el lector de pantalla no lo asocia (WCAG 1.3.1 / 4.1.2).
const CONTROL = /<(?:input|Input|select|textarea|Textarea|Select|Checkbox|Switch|PasswordInput|CountrySelect)\b/;
function unlabeled(src) {
  const lines = [];
  for (const m of src.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)) {
    if (/htmlFor=/.test(m[1]) || CONTROL.test(m[2])) continue;
    lines.push(src.slice(0, m.index).split("\n").length);
  }
  return lines;
}
// <Button>/<button> con solo un icono y sin aria-label: sin nombre accesible (WCAG 4.1.2). Recorre llaves/comillas porque los atributos traen "=>".
function iconOnlyWithoutLabel(src) {
  const lines = [];
  for (const m of src.matchAll(/<(Button|button)\b/g)) {
    let i = m.index + m[0].length, depth = 0, q = null;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") { q = c; continue; }
      if (c === "{") depth++; else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    const end = src.indexOf("</" + m[1] + ">", i);
    if (end < 0 || !/^\s*<[A-Z]\w+\b[^>]*\/>\s*$/.test(src.slice(i + 1, end)) || /aria-label/.test(src.slice(m.index, i + 1))) continue;
    lines.push(src.slice(0, m.index).split("\n").length);
  }
  return lines;
}
for (const root of SCOPE) for (const p of files(root)) {
  for (const n of iconOnlyWithoutLabel(readFileSync(p, "utf8"))) { console.error(`${p}:${n}: boton de solo icono sin aria-label`); bad++; }
  for (const n of unlabeled(readFileSync(p, "utf8"))) { console.error(`${p}:${n}: <label> sin htmlFor: asociarlo al campo (htmlFor + id)`); bad++; }
  readFileSync(p, "utf8").split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\{?\/\*|\*)/.test(line)) return; // comentarios
    for (const [re, msg] of RULES) if (re.test(line)) { console.error(`${p}:${i + 1}: ${msg}`); bad++; }
  });
}
// Pantallas de acceso (login, registro, recuperar/nueva/activar contraseña): sus piezas viven en components/auth.
const AUTH_FILES = [
  "client/src/components/auth",
  "client/src/pages/login.tsx",
  "client/src/pages/register.tsx",
  "client/src/pages/forgot-password.tsx",
  "client/src/pages/reset-password.tsx",
  "client/src/pages/activate-account.tsx",
  "client/src/pages/auth-callback.tsx",
];
const AUTH_RULES = [
  [/bg-green-50/, "caja de ayuda con fondo verde: las pantallas de acceso van sin adornos (AuthNotice: nota sin caja)", []],
  [/(?<![\w-])rounded-(?:md|lg|xl)(?![\w-])/, "radio suelto: usar rounded-control / rounded-full / el del componente", []],
  [/<h1\b/, "titulo a mano: usar AuthHeader (o AuthNotice pageTitle)", ["auth-header.tsx", "auth-notice.tsx", "auth-loading.tsx"]],
  [/z\s*\.string\(\)[^,;]*\.email\(/, "validacion de email a mano: usar emailSchema (lib/auth-schemas.ts)", []],
  [/type=["']email["']/, "campo de email a mano: usar AuthEmailField", ["auth-email-field.tsx"]],
  [/<ArrowLeft\b/, "enlace de volver a mano: usar AuthBackLink", ["auth-back-link.tsx"]],
  [/<Spinner\b/, "carga a mano: usar AuthLoading", ["auth-loading.tsx"]],
  [/role="alert"/, "aviso de error a mano: usar AuthAlert", ["auth-alert.tsx"]],
];
for (const root of AUTH_FILES) for (const p of files(root)) {
  const name = p.replace(/\\/g, "/");
  readFileSync(p, "utf8").split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\{?\/\*|\*)/.test(line)) return;
    for (const [re, msg, allowed] of AUTH_RULES) if (re.test(line) && !allowed.some((a) => name.endsWith(a))) { console.error(`${p}:${i + 1}: ${msg}`); bad++; }
  });
}
// Cada pantalla de acceso va sobre el mismo cascaron.
for (const p of AUTH_FILES.filter((f) => f.includes("/pages/"))) {
  if (!readFileSync(p, "utf8").includes("<AuthShell")) { console.error(`${p}: pantalla de acceso sin AuthShell`); bad++; }
}
// Pichangas (/play): espacios en la rejilla de 4px. 0.5/1.5/2.5/3.5 (2/6/10/14px) no existen en el sistema; py-0.5 y el desplazamiento
// optico negativo del punto de estado (-bottom-0.5/-right-0.5) son las unicas excepciones.
const GRID_FILES = ["client/src/components/pichangas", "client/src/pages/play.tsx", "client/src/pages/admin-play.tsx"];
const OFF_GRID = /(?<![\w-])(-?)(?:gap-x|gap-y|gap|space-x|space-y|px|py|pt|pb|pl|pr|p|mx|my|mt|mb|ml|mr|m|top|right|bottom|left|inset-x|inset-y|inset|size|h|w)-(?:0\.5|1\.5|2\.5|3\.5)(?![\w.])/g;
for (const root of GRID_FILES) for (const p of files(root)) {
  if (!/\.tsx$/.test(p)) continue;
  readFileSync(p, "utf8").split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\{?\/\*|\*)/.test(line)) return;
    for (const m of line.matchAll(OFF_GRID)) {
      if (/^py-0\.5$/.test(m[0]) || (m[1] === "-" && /-0\.5$/.test(m[0]))) continue;
      console.error(`${p}:${i + 1}: espacio fuera de la rejilla de 4px (${m[0]}): usar 1, 2, 3, 4...`); bad++;
    }
  });
}

// Botones y campos SOLO desde las primitivas de components/ui (Button, IconButton, LinkButton, Input, Textarea, SelectField,
// Checkbox, Chip, Tabs) y las piezas de armazon de night-controls (NightNavButton, NightListRow, NightTile). Vale para TODO client/src.
// Excepciones: tarjeta, fila, celda o avatar entero clicable con rol propio (acceso por teclado y lectores), con RING.
const RAW_ALLOWED = ["night-controls.tsx", "venue-gallery.tsx", "match-cover-field.tsx", "match-card.tsx", "ticket-row.tsx", "player-row.tsx", "profile-photo.tsx", "inline-date-time-picker.tsx"];
const RAW_CONTROL = /<(?:button|input|textarea|select)(?=[\s>]|$)/; // $: el tag puede cerrar la linea (con LF, como en CI, se escapaba)
// Nombres de la familia vieja (night/admin): se unificaron en components/ui. No reintroducirlos.
const REMOVED = /\b(PitchButton|AdminButton|NightCompactOutlineButton|NightIconButton|NightInput|NightTextarea|NightField|NightCheckbox|AdminField|AdminInput|AdminTextarea|AdminSelect|NightBadge|AdminBadge|NightChip|QuickPill|AdminPills|NightTabs|NightLinkButton|NightBackLink|OutlinedControl|OutlinedField)\b/;
// Primitivas de control: cada una lleva data-ui (el panel "Componentes" del grid overlay las cuenta).
const NEEDS_DATA_UI = ["button", "icon-button", "link-button", "back-button", "input", "textarea", "select", "checkbox", "field", "chip", "badge", "tabs", "toggle-switch", "item-title", "overline"].map((n) => `client/src/components/ui/${n}.tsx`);
for (const root of ["client/src", "tests"]) for (const p of files(root)) {
  if (!/\.tsx?$/.test(p)) continue;
  const name = p.replace(/\\/g, "/");
  const src = readFileSync(p, "utf8");
  if (NEEDS_DATA_UI.includes(name) && !src.includes("data-ui=")) { console.error(`${p}: primitiva sin data-ui="Nombre"`); bad++; }
  const raw = name.startsWith("client/src/") && name.endsWith(".tsx") && !name.includes("/components/ui/") && !name.includes("/components/dev/") && !RAW_ALLOWED.some((x) => name.endsWith(x));
  src.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\{?\/\*|\*)/.test(line)) return;
    if (raw && RAW_CONTROL.test(line)) { console.error(`${p}:${i + 1}: control a mano: usar Button, IconButton, LinkButton, Input, Textarea, SelectField, Checkbox, Chip o Tabs de components/ui`); bad++; }
    const old = line.match(REMOVED);
    if (old) { console.error(`${p}:${i + 1}: ${old[1]} ya no existe: usar la primitiva de components/ui`); bad++; }
    if (name.endsWith(".tsx") && /<AdminTh\b[^>]*>\s*Acciones/.test(line)) { console.error(`${p}:${i + 1}: columna Acciones a mano: usar AdminActionsTh y AdminActionsTd`); bad++; }
  });
}

// Tipografia (CLAUDE.md, "Cinco niveles"): bold solo en el titulo de pagina (text-heading) y en montos (PriceTag); sin
// extrabold/black ni tracking; texto con night-text/night-muted (gray-900/700 solo en components/ui); titulos con su componente.
// Fuera: components/dev (herramienta) y la landing (escala propia text-h1/text-h2).
const TYPO_SKIP = (n) => n.includes("/components/dev/") || n.endsWith("pages/landing.tsx");
const BOLD_ALLOWED = ["components/pichangas/match-bits.tsx"]; // PriceTag
// Encabezados a mano permitidos: los componentes de titulo y las excepciones documentadas (ticket, departamento, cabecera movil, h1 sr-only del feed).
const HEADING_ALLOWED = ["components/pichangas/night-ui.tsx", "components/auth/auth-header.tsx", "components/pichangas/match-pass.tsx", "components/pichangas/admin-geo.tsx", "components/pichangas/mobile-sub-header.tsx", "pages/play.tsx"];
for (const p of files("client/src")) {
  const name = p.replace(/\\/g, "/");
  if (!name.endsWith(".tsx") || TYPO_SKIP(name)) continue;
  const inUi = name.includes("/components/ui/");
  readFileSync(p, "utf8").split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\{?\/\*|\*)/.test(line)) return;
    const at = `${p}:${i + 1}`;
    if (/\bfont-bold\b/.test(line) && !/\btext-heading\b/.test(line) && !BOLD_ALLOWED.some((x) => name.endsWith(x))) { console.error(`${at}: font-bold solo en el titulo de pagina (NightHeading) o en montos (PriceTag); usar font-semibold`); bad++; }
    if (/\bfont-(extrabold|black)\b/.test(line)) { console.error(`${at}: font-extrabold/font-black no existen en la escala`); bad++; }
    if (/\btracking-(tighter|tight|normal|wide|wider|widest)\b/.test(line)) { console.error(`${at}: sin tracking-*: la tipografia usa su espaciado de fabrica`); bad++; }
    if (!inUi && /\btext-gray-(900|700)\b/.test(line)) { console.error(`${at}: texto con text-night-text / text-night-muted, no text-gray-900/700`); bad++; }
    if (!inUi && /<h[1-3](?=[\s>])/.test(line) && !HEADING_ALLOWED.some((x) => name.endsWith(x))) { console.error(`${at}: titulo a mano: usar NightHeading (pagina/seccion), ItemTitle (item) o DialogTitle`); bad++; }
  });
}

if (bad) { console.error(`\n${bad} violacion(es) de reglas de campos`); process.exit(1); }
console.log("check:field-rules OK");

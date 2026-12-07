# Pichanguito

## Maquetacion: margen lateral y grilla

### Margen lateral de pagina: 16 / 24 / 32

El margen horizontal de las vistas es el token `--spacing-page-horizontal` (clase `px-page-h`, `Container`, y
`-mx-page-h` para el sangrado a borde en movil): **16px** en movil, **24px** desde 640px (`sm:`) y **32px** desde
768px (`md:`/`lg:`). No escribir `px-4 sm:px-6 md:px-8` suelto en cada pagina: usar `px-page-h`.
`Container compact` (`px-card-gap`, 12/16px) es la excepcion: listas que deben aprovechar el ancho (chats).
`Container` (`components/ui/Container.tsx`) centra un ancho de lectura fijo (`max-w-content`, 672px); dentro de una
columna mas ancha pasar `fullWidth` para no doble-centrar.

### Envoltorio de pantallas de lista

`ListScreen` (`components/ui/list-screen.tsx`, lo usa `admin-play.tsx`) es el envoltorio del contenido (`py-page-top`,
`px-page-h` o `compact`, `space-y-section-gap`). No armar `<Container ... py-page-top ...>` a mano.

### Overlay de grilla (solo desarrollo)

El boton "Columnas" (`components/dev/grid-overlay.tsx`) dibuja las 12 columnas en rojo al 10% sobre `.shell-grid`.
Es una ayuda de dev; no hay un layout de 3 columnas vigente (`ThreeColumnLayout` se elimino con el modulo de tutorias).
El boton "Componentes" del mismo panel resalta en verde lo que sale de una primitiva (`[data-ui]` en `ui/*` y
`night-controls`) y en rojo los `button`/`input`/`select`/`textarea` escritos a mano; muestra el conteo de ambos.
Las primitivas nuevas deben llevar `data-ui="Nombre"`.

## Rutas: en ingles, con fuente unica

Se definen en `client/src/lib/routes.ts` (`ROUTES`, `PLAY_ROUTES`, `PLAY_PATTERNS`, `ADMIN_ROUTES`, `AUTH_ROUTES`): no escribir
literales de ruta en componentes. La UI sigue en espanol. Rutas vigentes: `/` (pagina principal publica, `pages/landing.tsx`; su contenido e imagenes en `lib/landing-content.ts` y `public/landing/`) y `/play*` (el feed de partidos es `/play`; `mine`, `chats`, `profile`,
`host`, `host/new`, `/:id`, `/:id/pass`, `/:id/pay`), `/panel*` (admin), `/login`, `/register`, `/auth/callback`,
`/reset-password`, `/forgot-password`, `/activate-account`, `/privacy`, `/terms`, `/delete-account`.

- Las rutas antiguas de partido (`LEGACY_ROUTES`: `/play/match/:id[/pass|/pay]` y `/play/m/:id[/pass|/pay]`) siguen como
  redirecciones del lado del cliente que conservan `:id`, la query y el hash: enlaces de invitacion ya compartidos las contienen. No borrarlas.
- No renombrar `/auth/callback`, `/reset-password` ni `/forgot-password`: estan en la lista de redirecciones de Supabase.
- Una ruta nueva: agregarla a `routes.ts` y a `App.tsx`; si reemplaza una existente, dejar la anterior en `LEGACY_ROUTES`.

## Direccion de diseno vigente: estilo WhatsApp (toda la interfaz, global)

A partir de ahora TODA la interfaz va por el estilo de WhatsApp: sobrio, limpio, con poco
"chrome" decorativo. Aplica a mobile, tablet y escritorio y a todos los roles (jugador, host,
admin). Es la unica direccion de diseno: las reglas de tarjetas de mas abajo (antes llamadas "Bento")
son solo base de layout (canvas gris + tarjetas blancas sin sombra) y no compiten con ella.

### Reglas de diseno vigentes (decididas el 2026-11-30)

- **Paleta**: la marca es negro/gris (`primary-*`, `gray-*`). El unico acento cromatico es `brand` (amarillo `#ffd60a`),
  solo como relleno de la accion principal con `brand-on`; nunca como texto sobre blanco. Exito/en linea/"Inscrito" = verde
  semantico (`success-*`, solo para estados); error = crimson (`error`, `error-fg`). No hay morado, coral ni azul. En comentarios y docs citar el
  token, no un color ("el morado", "el verde").
- **Tipografia**: Geist para titulos e interfaz (`--font-family`: botones, navegacion, etiquetas) e Inter para los parrafos (`--font-text`, se aplica a todo `<p>`; clase `font-text`). Se sirven desde `public/fonts` (variables, latin). `font-satoshi` es un alias de `--font-family` (el nombre es legado), presente en las superficies `night` (`PlayerShell`, `play.tsx`,
  `AuthShell` en modo night, `ErrorBoundary`); no va en pantallas generales.
- **Tema**: un solo tema, claro. No hay modo oscuro: no escribir `dark:` ni reintroducir `.dark`/`darkMode`. Los tokens
  `night-*` son legado de nombre: significan "superficie del jugador" y son claros.
- **Una sola familia de controles (decidido 2026-12-07)**: todos los botones, campos, chips, estados y pestanas salen de
  `components/ui`, en jugador, host, admin, acceso y pagina publica. Las clases compartidas (`RING`, `PRESS`, `FIELD_BASE`,
  `FIELD_FOCUS`, `FIELD_INVALID`, `FIELD_ERROR`, `FIELD_COMPLETE`) viven en `components/ui/control-styles.ts`.
  - `Button` (`variant` primary/secondary/outline/ghost/danger/danger-outline/link, `size` md 48 / sm 40 / xs 32 con zona
    tactil de 40, `isLoading`, `asChild`), `IconButton` (`variant` surface/soft/primary/ghost, `size` sm/md/lg, `aria-label`
    obligatorio), `BackButton`, `LinkButton`/`BackLink`, `Input`, `Textarea`, `SelectField` (o `Select` de Radix), `Checkbox`/
    `CheckboxField`, `Field`, `Chip`/`ChipGroup`, `Badge`, `Tabs`, `ToggleSwitch`.
  - API comun: `variant` para el estilo y `size` en la escala xs/sm/md/lg. No hay `tone` ni `compact`. El error de un campo se
    marca con `aria-invalid` (lo pone `Field`). Pesos: botones y pestanas `font-semibold`; chips y badges `font-medium`.
  - No pasar alto, radio, padding ni peso por `className`. Una primitiva nueva lleva `data-ui="Nombre"`.
  - `components/pichangas/night-controls.tsx` conserva solo piezas de armazon (`NightNavButton`, `NightListRow`, `NightTile`).
    Los nombres viejos (`PitchButton`, `AdminButton`, `NightInput`, `AdminField`, `NightBadge`, `QuickPill`, `NightTabs`…)
    no existen: `check:field-rules` falla si reaparecen y tambien con un `<button>`/`<input>` a mano en cualquier archivo de
    `client/src` fuera de `components/ui`.
  - Un elemento con rol propio (tarjeta o fila entera clicable, celda de calendario) puede ser `<button>` crudo con `RING`,
    `aria-label` si solo lleva icono y alto tactil minimo de 40px; se agrega a `RAW_ALLOWED` del script.

#### Consistencia (ronda 3, 2026-11-30)

- **Hora y fecha**: la hora va sin cero a la izquierda ("8:00 PM", nunca "08:00 PM"); el dia se escribe con `dayLabel` (Hoy, Mañana, "Mié 2") y la hora con `time12Label`/`timeRange12` (`lib/pichangas.ts`). Entre dia y hora va un espacio, no un punto. Los selectores de fecha usan `DateTimeField`, no `datetime-local`.
- **Encabezados**: titulo de pantalla = `NightHeading` (h1, `text-heading` negrita); titulo de seccion = `NightHeading level={2}` (h2 `text-subheading` semibold); titulo de item = `ItemTitle`. Nada de `<h1>`..`<h3>` a mano (`check:field-rules`). Excepcion: el titulo del ticket (`match-pass.tsx`) y el nombre del departamento en `admin-geo.tsx` usan h2 `text-heading` a proposito.
- **Estados duplicados**: en pichangas se usan los de `night-states.tsx` / `night-ui.tsx` (`NightEmpty`, `NightSkeleton`, `DetailSkeleton`, `LoadError`); no usar `Skeleton`/`Spinner` de `components/ui` dentro de superficies night.
- **Espaciado**: `section-gap` y `card-pad` son responsivos (16→24 px y 12→16 px). Un `gap-4`/`p-4` suelto es valido cuando se quiere 16 px fijos en todos los anchos; no se sustituye a ciegas por el token.
- **Tamanos**: `size-N`/`h-N w-N` en contenedores, avatares, esqueletos y puntos es normal; los iconos de lucide llevan siempre `size-icon-*`.
- **Zona horaria**: `date-format.ts` (`client/src/lib/date-format.ts`) es la unica fuente de la zona horaria (`LIMA_TZ`); no declarar otra constante de zona horaria.
- **Rutas inexistentes**: `pages/not-found.tsx` (español, tema night). `public/offline.html` usa la paleta actual; al cambiarlo, subir `CACHE_NAME` en `public/service-worker.js`.

#### Modulo de tutorias eliminado (2026-11-30)

El modulo antiguo de tutorias (pedidos, tutores, candidatos, chat de tareas, `admin-dashboard`) se elimino del cliente y del servidor el
2026-11-30. Sus tablas siguen en la base de datos a proposito y NO estan en drizzle: `drizzle.config.ts` usa `tablesFilter` con las 17
tablas vigentes, asi que no esperar verlas con `db:push` (y `db:push` nunca las borra). El codigo es recuperable en Git (commits
`1565e574`, `1aa1fad0`, `0dd6ca0d`). Al agregar una tabla nueva, anadirla a `tablesFilter`.

#### Perfil, chat y listas (reglas ya decididas; extender a pantallas nuevas)

- **Perfil / cuenta**: en el sidebar de escritorio el trigger es avatar `sm` + nombre truncado en una linea
  (`UserProfileSelector` con `showName`); en el header movil/tablet (`ProfileMenuButton`) solo el avatar. Sin borde,
  sin chevron, sin hover y sin tooltip. El nombre va tambien en `aria-label`. Un solo montaje por tamaño (`useMediaQuery(MQ.lg)`);
  el menu es un popover blanco con `shadow-float` (unica sombra). Las acciones salen de `components/account/use-account-actions.ts`: no repetirlas en cada vista.
- **Burbujas del chat** (`pichangas/chat-panel.tsx`): propia a la derecha en gris neutro (`bg-bubble-own`, token
  `--chat-bubble-own`), ajena a la izquierda blanca con borde (`bg-bubble-other` + `border-night-border`); colita arriba
  (`rounded-tr-xs`/`rounded-tl-xs`); `rounded-lg`, padding `px-4 py-3`, sin sombra.
- **Lista de chats**: filas `NightListRow` (`night-ui.tsx`) en `chats-view.tsx`; fila abierta en gris suave (`bg-gray-50`, el mismo color del hover).
- **Radio de filas de lista (hover/seleccion)**: `rounded-md` (12px), no `rounded-xl`: una fila baja (~70px) con 24px de radio casi se vuelve capsula al resaltarse.
- **Menos adornos**: sin bordes, sombras ni chevrons decorativos donde el color de fondo y el
  espacio ya separan; sin etiquetas redundantes. Iconos simples de una sola linea.
- **Color de marca**: negro/gris con acento `brand` solo como acento (acciones, contadores, estados activos), no como
  fondo de grandes superficies.

## Sistema de tarjetas y tokens (base de layout; antes "Bento")

Excepcion (2026-12-06): la pagina principal publica (`pages/landing.tsx`) NO usa Bento: cabecera de ancho completo con borde inferior, portada
de borde a borde y franjas blancas / `bg-gray-50` con el contenido centrado (`Band`), sin tarjetas flotantes sobre canvas gris.

Toda vista o tarjeta nueva sigue metodologia Bento Grid: modulos
encapsulados independientes sobre canvas neutro, no bloques pegados con
divisores.

- Fondo de pantalla: canvas neutro (`bg-gray-100`, no blanco puro).
- Tarjetas/modulos: blancos, flotan sobre ese canvas, bordes `rounded-lg` (16px; `Card`, `Dialog` y los avisos ya lo traen). Imagenes grandes del chat
  siguen en `rounded-xl` (24px). `tailwind.config.ts` no define `rounded-2xl`/`rounded-3xl`: no usarlos, no generan CSS.
- Separacion entre modulos: color de fondo (tarjeta blanca sobre canvas `bg-gray-100`) +
  espacio (`gap`), SIN sombra en las tarjetas (nada de `shadow-sm`/`shadow-md`/`hover:shadow-*`;
  el componente `Card` ya no la trae) y sin lineas divisorias (`border-b`, `divide-y`) agresivas.
  La sombra queda solo para capas flotantes (menus, popovers, modales, headers sticky).
- Padding interno holgado (`p-6`/`p-8`), no comprimido.
- Cada tarjeta es su propia unidad encapsulada — no un grid con celdas que
  comparten borde interno.

### Tarjetas dentro de modales

El modal ya es `bg-white`, asi que una tarjeta blanca sin borde no se distingue.
Agrupar controles (toggles, bloques de opciones) con
`bg-card rounded-lg border border-border p-card-pad` (tokens semanticos de `index.css`/`tailwind.config.ts`: `--card`, `--border`, `--spacing-card-padding`; no colores sueltos). No usar `bg-gray-100`
para tarjetas (es el color del canvas) ni `border-t`/`divide-y` para separar
bloques. Titulo del modal: `text-subheading font-semibold` y descripcion `text-label text-muted` (ya lo aplican `DialogTitle`, `AlertDialogTitle`, `SheetTitle` y `AdminFormDialog`: no pasar tamano/peso por modal).

### Radios: tarjetas vs miniaturas

- Tarjetas/modulos: `rounded-lg` (16px). Imagenes grandes en burbujas: `rounded-xl` (24px).
- Miniaturas de archivo/imagen chicas (hasta ~100px: previews de imagen,
  filas de adjuntos, comprobante de pago):
  `rounded-md` (12px). Un radio de 24px en 96px casi las vuelve un circulo.
- Miniaturas sin borde grueso: `bg-white shadow-sm` (Bento), no `border`.
  Si la imagen es un comprobante/captura, `object-contain` (no `object-cover`)
  para no recortar monto/fecha/operacion.

### Radios: que token para que (guardrail: `scripts/check-radius.mjs`, parte de `check:tokens`)

- Tarjeta / modulo: `rounded-lg`. Capa flotante (popover, menu, navigation viewport, dialog, toast): `rounded-lg`.
- Campo de formulario: `rounded-control`. Boton, chip, badge, buscador: `rounded-full`. Fila de lista: `rounded-row`. Miniatura: `rounded-thumb`.
- Elemento anidado dentro de una superficie de 12px (item de menu, pestana activa, badge sobre portada): `rounded-sm` (8px, concentrico).
- Esqueleto (`Skeleton`): el mismo radio del contenido que reemplaza; nunca `rounded-xl` (24px) en alturas bajas.
- Prohibido: `rounded` suelto, `rounded-[..]`, `rounded-2xl/3xl`, `borderRadius` numerico (usar `var(--radius-*)`). Preferir el token con intencion sobre `rounded-md`.

### Radios: burbujas de chat

- Burbuja de mensaje (texto, cita de cotizacion): `rounded-lg` (16px). No usar
  `rounded-sheet` (20-24px): en burbujas de una linea (~40px de alto) casi iguala
  la mitad de la altura y se ve como pildora, y empuja texto y flecha contra la curva.
- "Colita" en la esquina SUPERIOR: `rounded-tl-xs` (2px) en mensajes
  de la contraparte y `rounded-tr-xs` en los propios.
- Padding interno de texto: `px-4 py-3`. Documento solo e imagen sola van sin padding
  (`p-0 overflow-hidden`): la propia tarjeta/imagen es la burbuja.
- Recordatorio: `rounded-2xl`/`rounded-3xl` no existen en `tailwind.config.ts` (no
  generan CSS); los radios validos son `xs, sm, md, lg, xl, card, sheet, modal, full`.

### Campos de formulario

Reglas unicas para `Input`, `Textarea`, selectores de fecha y cualquier campo nuevo. Los componentes base
(`components/ui/input.tsx`, `textarea.tsx`) ya las traen: no se repiten ni se parchean con `!` en cada pantalla.

- **Etiqueta:** ARRIBA del campo (decidido 2026-12-07), de una sola fuente: `Field` (`components/ui/field.tsx`), `text-label font-medium`, con asterisco si es obligatorio y "(opcional)" si no. Hijo en funcion `{(c) => <Input {...c} />}` o elemento + `htmlFor`; pone `aria-invalid`, `aria-describedby` y `aria-required`. Excepciones: controles que no son un campo (foto de perfil, adjuntar comprobante).
- **Separacion entre campos:** token `field-gap` (32px, en `index.css`), `gap-field-gap` o `space-y-field-gap`, en pantallas y formularios (`AdminFormDialog` ya lo trae). Un campo y sus chips: `space-y-2`. No escribir `gap-4`/`space-y-4` sueltos entre campos.
- **Alto:** `h-field` / `min-h-field` (token `--field-height`, 48px). Barra de busqueda, selector de fecha y campos
  de monto usan el mismo alto.
- **Radio de campos:** token `rounded-control` (`--radius-control`, 12px; `Input` y `Textarea` lo traen). Excepcion con `rounded-full`: `Input shape="pill"` (chat y buscador).
- **Radio de botones:** `rounded-full`, en la base de `Button` (`components/ui/button.tsx`). No pasarlo por `className` ni pisarlo por boton.
- **Otros radios con token:** miniaturas `rounded-thumb`, filas y celdas de lista/calendario `rounded-row`, hojas `rounded-sheet` (todos 12px salvo la hoja): no escribir `rounded-md`/`rounded-xl` sueltos.
- **Texto:** `text-base` (16px fijo, tambien en escritorio). Menos de 16px hace que iOS haga zoom al enfocar.
  `text-body`/`text-caption` son para parrafos y metadatos, no para lo que se escribe. La regla base de
  `index.css` ("4. COMPONENTES - INPUTS") fija lo mismo para `<input>`, `<textarea>` y `<select>` sin clases, con
  `:where()` (especificidad cero): las utilidades ganan, por eso **no hacen falta overrides con `!`**.
- **Borde y fondo:** `border border-field bg-white` (gray-300). Sin sombra.
- **Placeholder:** `placeholder:text-muted` (gray-700), 16px; un boton o caja que imita un campo usa `FIELD_PLACEHOLDER` (`ui/input.tsx`). `gray-500` sobre blanco da ~2:1 y no se lee; no usarlo
  en texto (ni en placeholders ni en estados vacios).
- **Foco de campos:** borde `pitch` (negro) + halo `ring-2 ring-gray-200` (`FIELD_FOCUS`). **Foco de botones, chips, pestanas y enlaces:**
  `RING` de `control-styles.ts` (anillo negro con separacion). Nunca `outline` del navegador.
- **Hover de superficies clicables blancas**: **todas** (chips, selector de fecha y campos que se abren al tocarlos) `hover:bg-gray-50`: el color de marca se reserva para estados (seleccionado, campo completo con borde de marca). `gray-50` y no `gray-100`, que es el color del canvas.
  `gray-100` solo sobre fondos de color o botones `ghost`.
- **Error:** un solo rojo (crimson, tokens `--error` / `--error-fg`): borde `border-error` y mensaje `text-error-fg`; en formularios, borde de 2px con `FIELD_ERROR` de `ui/input.tsx`, que manda sobre `FIELD_COMPLETE`. Texto sobre `bg-error-bg`: `text-error-strong`. No hay `coral-*`.
  Se muestran tras el primer intento de envio; el minimo de caracteres puede validarse en vivo.
- **Estados de marca:** `primary-600` (negro) para texto de acento y borde de campo completo (2px, `FIELD_COMPLETE` de `ui/input.tsx`), `primary-50` para fondos
  suaves. No mezclar los alias `primary-*` / `success` con la escala `primary-*` dentro de una misma pantalla.
- **Obligatorio / opcional:** los obligatorios llevan asterisco (`<span aria-hidden className="text-error-fg">*</span>`)
  y `aria-required`; los opcionales, "(opcional)" en `text-gray-700 font-normal`.
- **Objetivo tactil:** minimo 40px de alto en acciones secundarias (`h-10`); 44-48px en la accion principal.
- **Chips seleccionables:** `aria-pressed` con el estado. Un boton que parece deshabilitado debe estarlo
  (`disabled`); si debe seguir activo para validar, se mantiene con su estilo normal.
- **Una sola fuente de opciones:** listas repetidas (p. ej. plazos de entrega) viven en una constante compartida.
- **Chequeo automatico:** `scripts/check-field-rules.mjs` (parte de `npm run check:tokens`) prohibe en los archivos ya migrados: `placeholder:text-gray-*`, `text-gray-500`, `coral-*`, alias `primary-N`, `border-primary/success`, overrides `!rounded-/!h-/!border-`, `mix-blend-multiply`, skeleton a mano (`animate-pulse` + `bg-gray-*`) y `hover:bg-gray-100` sobre `bg-white`/`bg-card` en la misma linea. Solo mira la lista `SCOPE` del script (pantallas ya migradas, input/textarea, `components/auth` y las paginas de auth); al migrar una pantalla, agregarla ahi.

### Paleta oficial de tokens

La escala `gray-*` es 100% neutra (saturacion 0, sin matiz verdoso): el color de marca (negro/gris) vive en `primary-*`; no hay morado, coral ni azul: exito, en linea e "Inscrito" = verde (`success-*`), error = crimson, aviso = orquidea, info = aqua.

- Canvas / fondo global: `bg-gray-100` (neutro Bento).
- Tarjetas/modulos: `bg-white` + `rounded-lg` (16px), sin sombra.
- Bordes de inputs/selects/textareas: `border-field` (token `--border-field`, = gray-300); no `border-gray-300` suelto.
- Bordes: `border-gray-200` (o `border-slate-200/60` para tarjetas Bento
  con padding holgado).
- Marca (primary, negro): `primary-500` (base) / `primary-600` (primary-dark,
  estados activos/seleccionados).
- Textos: `gray-900` (titulos) / `gray-700` (cuerpo, muted).

Prohibido usar paletas stock de Tailwind ajenas al sistema (`emerald-*`,
`slate-*` como color, no como el uso puntual de borde arriba) en
componentes de marca o estados activos/seleccionados — generan CSS (estan
disponibles porque `colors` esta bajo `extend` en `tailwind.config.ts`,
sin purgar los defaults) pero introducen un segundo verde/gris en paralelo
a la escala `primary-*`/`gray-*` ya definida, la inconsistencia visual que
esta regla evita. Usar siempre `gray-*`/`primary-*` de la config.

### Tipografia: tokens responsivos para titulos y parrafos

Titulos y texto de parrafo usan los alias responsivos de `tailwind.config.ts`
(`fontSize`, valores desde CSS vars en `index.css`). **Rejilla 4pt: toda altura de linea es multiplo de 4px**
(`--lh-N`, utilidades `leading-4`..`leading-16`; el resto de `leading-*` de Tailwind no existe). Solo el titulo
cambia de tamano (breakpoint 768px):

- `text-heading` — titulo de pagina y montos destacados: 24px / linea 32px en movil, 28px / 36px desde 768px (+ `font-bold`).
- `text-subheading` — titulo de seccion y de modal u hoja (`Dialog`, `AlertDialog`, `Sheet`): 20px / 28px (+ `font-semibold`).
- `text-body` — parrafo e inputs: 16px / 24px.
- `text-caption` — metadata, etiquetas de la barra inferior y notas: 12px / 16px.
- `text-nav` (18px / linea 24px) — SOLO las filas del menu lateral de escritorio (menu lateral de `PlayerShell` y `night-controls.tsx`); no usarlo en otra parte.
- `text-label` (14px / linea 20px, `font-medium`) — botones, chips, estados (`Badge`), plazos, etiquetas de campo y descripciones de modal u hoja (son metadatos de apoyo, no lectura larga). Ya lo traen `Chip` y `Badge` (medium) y `Button` (`size="sm"`, semibold).
- Mensajes de error y ayuda de un campo: `text-caption` (12px), igual en todos los formularios. El error se pinta SOLO con `FieldError` (`components/ui/field-error.tsx`: icono + rojo, sin caja ni negrita); `Field` y `AuthAlert` ya lo usan.
- **Montos destacados**: `PriceTag` (`pichangas/match-bits.tsx`, bold): `size="md"` (`text-subheading`) en tarjetas y totales, `size="lg"` (`text-heading`) en el monto a pagar del checkout. No `text-xl`/`text-3xl`.

**Cinco niveles en una pantalla** (el feed de `/play` es el ejemplo vivo; no inventar un sexto tamano):

| Nivel | Componente | Token | Peso | Ejemplo |
|---|---|---|---|---|
| Titulo de pagina | `NightHeading` (h1), `AuthHeader` | `text-heading` | bold | "Pichangas" |
| Titulo de seccion | `NightHeading level={2}` | `text-subheading` | semibold | "Reserva tu cupo", "Chats" |
| Titulo de item | `ItemTitle` (`ui/item-title.tsx`; `muted`, `truncate`, `lines`; `size="lg"` sube a 20px desde `lg:` en las tarjetas anchas del feed y de Mis entradas) | `text-body` | semibold | partido del feed, entrada, fila de chat, regla |
| Rotulo de dato | `InfoTitle` (`detail-cards.tsx`) | `text-label` | semibold | "Fecha", "Total" |
| Sobretitulo | `Overline` (`ui/overline.tsx`, mayusculas), `AdminTh` | `text-caption` | semibold | "Región", cabecera de tabla |
| Monto | `PriceTag` (`match-bits.tsx`) | `text-subheading` / `text-heading` | bold | "S/ 7" |
| Accion y estado | `Button`, `Chip`, `Badge` | `text-label` | semibold / medium | "Lleno", "Pagado" |
| Metadata | — | `text-caption` | normal | hora, sede, cupos |

Pesos permitidos: **bold solo en el titulo de pagina y en `PriceTag`**; semibold (secciones, items, rotulos, enfasis en linea y enlaces); medium (chips, estados y navegacion); normal. La navegacion activa NO cambia de peso (el texto no debe cambiar de ancho): se marca con fondo (`bg-night-high` en el menu lateral) o color (barra inferior). Color de texto: `text-night-text` / `text-night-muted` (`gray-900/700` solo dentro de `components/ui`); sin `tracking-*`. `check:field-rules` vigila bold, extrabold/black, tracking, gray-900/700 y titulos `<h1>`..`<h3>` a mano en todo `client/src` (salvo `components/dev` y la landing). Un componente que ya trae su tamano (`Chip`, `Badge`, `Button`) no se pisa con `text-sm`/`text-xs`/`text-label`.

**Escala fija** (`tailwind.config.ts`, toda en la rejilla): `text-xs` 12, `text-sm` 14, `text-base` 16, `text-xl` 20, `text-2xl` 24,
`text-3xl` 28, `text-4xl` 36, `text-5xl` 48 (sin `clamp()` fluidos). En la interfaz se usan los ALIAS, no estos: `text-sm`, `text-xs`,
`text-2xs` y `text-lg` estan prohibidos (usa `text-label` / `text-caption`; `text-2xs` y `text-lg` ya no existen). `text-base` queda
solo para campos de formulario (16px fijo, iOS no hace zoom). `text-xl`..`text-5xl` son display (emojis, ilustraciones), nunca en
`h1`/`h2`/`DialogTitle`. Interlineado: solo el de los alias o `leading-4`..`leading-16`; `leading-tight/snug/normal/relaxed` estan
prohibidos (no dan multiplos de 4). `check:tokens` lo vigila en TODO `client/src` (excepciones: `user-avatar.tsx`, iniciales
proporcionales al avatar). Nunca `text-[Npx]`
ni `fontSize` numerico inline. En graficos recharts (props `tick`/
`contentStyle`, que no aceptan clases) usar `fontSize: "var(--text-caption)"`;
en `<tspan>` usar `className="text-heading"`/`text-caption`. Unicos
`fontSize` calculados permitidos: el proporcional al tamano de
`user-avatar.tsx` (iniciales) y `inherit`.

### Componentes unicos: presencia y pildoras

No armar a mano lo que ya tiene componente:

- **Estado de conexion** (punto y/o "En línea" / "Hace 5 min"; sobre un avatar, `className={PRESENCE_ON_AVATAR}`): `PresenceIndicator`
  (`client/src/components/ui/presence-indicator.tsx`). Props: `showLabel`, `hideDot`, `size`,
  `isOnline`, `lastSeen`. El calculo del "hace cuanto" es `getTimeAgo` en `lib/connection-utils.ts`.
- **Adjuntar archivos**: `AttachField` (`components/ui/attach-field.tsx`): borde punteado, icono y texto centrados. `onClick` abre el selector de la pantalla; `htmlFor` enlaza un `<input type="file">`.
- **Avatares**: `UserAvatar` (`components/ui/user-avatar.tsx`) con tokens de tamano `size="2xs"` (20, celdas de tabla densas), `"xs"` (24, inline con el nombre), `"sm"` (32), `"md"` (40, default), `"mdl"` (48, filas de lista), `"lg"` (64), `"xl"` (100). Solo tokens (el tipo no acepta px sueltos); para un tamano nuevo, agregarlo a `AVATAR_SIZES`.
- **Pildoras de estado** (estados, roles, conteos): `Badge` (`components/ui/badge.tsx`), `rounded-full font-medium`, `size` md/sm,
  variantes `neutral`, `muted`, `dark`, `brand`, `success` (`success-bg`), `danger` (`error-bg`), `info`, `outline`, `white`.
  Nada de `<span className="rounded-… px-… py-…">` sueltos ni overrides de tamano, peso o color.
  No es clicable: un filtro o atajo es un `Chip`.
- **Chips / filtros / atajos**: `Chip` (`components/ui/chip.tsx`, `rounded-full`, `size` md 40 / sm 32 con zona tactil de 40). Activo = relleno negro (`bg-pitch`), inactivo = gris (`bg-night-high`). Con `active` es seleccionable (`aria-pressed`); sin `active` es una accion.
  Una fila de opciones unicas va en `ChipGroup`. Las pestanas NO son chips: usar `Tabs` (`components/ui/tabs.tsx`, subrayadas). No armar `<button className="rounded-full …">` sueltos.
- **Pantallas de acceso**: `AuthShell`, `AuthHeader`, `AuthMethodOptions` (paso correo/Google), `AuthEmailField`, `AuthPasswordInput`, `AuthBackLink`, `AuthAlert`, `AuthNotice` y `AuthLoading` (`components/auth`); validaciones en `lib/auth-schemas.ts`. `check:field-rules` falla si una pantalla arma la suya.
- **Papelera**: `IconButton` con `<Trash2>` (solo icono) o `Button variant="danger-outline"` (con texto). Confirmar con `ConfirmDialog destructive`.
- **Avisos (toast y push)**: un solo componente, `toast()` de `hooks/use-toast.ts` (se pinta en `<Toaster />`; piezas en
  `components/ui/toast.tsx`). No armar tarjetas flotantes propias con `fixed`/`z-toast`. Tarjeta blanca `rounded-lg` con `shadow-modal`
  y circulo de icono segun el estado: `variant` omitido = informativo (`primary-50`), `"success"` = exito, `"destructive"` = error.
  `icon` cambia el icono (p. ej. `Bell`). Si el aviso pide una decision: `action` = `<ToastAction altText="…">` (boton de marca, `altText`
  obligatorio) y `cancel` = `<ToastCancel>` (secundario, solo cierra). Sin `action` no hay botones: los avisos de "ya paso" solo llevan
  la X. Sale uno a la vez (`TOAST_LIMIT = 1`); un aviso con decision usa `duration: Infinity` para quedarse hasta que el usuario decida
  (ejemplo vivo: `components/modals/push-notification-modal.tsx`). Posicion: movil sobre la barra inferior, escritorio abajo a la derecha.

### Estados de pantalla y componentes unicos

No armar a mano lo que ya tiene componente:

- **Pantallas y estados vacios**: toda pantalla de `/play` va en `NightScreen` y todo vacio o error en `NightEmpty` / `LoadError`
  (`night-states.tsx`, `night-ui.tsx`). Se centran solos en el alto libre: el contenedor intermedio debe ser `flex flex-1 flex-col`. No usar
  alturas fijas (`min-h-[..]`, `vh`, `calc`) ni margenes para centrar.
- **Modales**: `Dialog`/`AlertDialog`, nunca `.modal-overlay` (sin focus trap ni Escape; `check:field-rules` lo prohibe).
- **Un solo montaje por breakpoint**: no renderizar dos vistas y ocultar una con `hidden`/`lg:hidden` (queries y testids duplicados). Usar `useMediaQuery` (`MQ.lg`) y montar una.
- **Volver**: `BackButton` (`components/ui/back-button.tsx`, 40px, `aria-label="Volver"`). No `<button><ArrowLeft/></button>`.
- **Accesibilidad**: elementos clicables que no son `<button>` llevan `role="button"`, `tabIndex={0}`, Enter/Espacio y anillo de foco; filtros/chips con `aria-pressed`; nav con `aria-current="page"`; botones de solo icono con `aria-label`; zoom del viewport nunca bloqueado.
- **Textos**: plurales con `pluralizeEs` (`lib/pluralize.ts`); fechas con `lib/date-format.ts`; puntos suspensivos `…`.
- `check:field-rules` vigila la lista `SCOPE` del script: al migrar un archivo, agregarlo.

## Limites y plurales

Los limites que comparten formulario y servidor (cuota, duracion, jugadores, nombre, correo, telefono, contrasena,
acompañantes, cancha, regla, subidas, `HOLD_MINUTES`) viven en `shared/limits.ts`: no repetir el numero
(`check:limits` lo vigila). Las imagenes se reducen antes de subir con `prepareImage` (`lib/image-upload.ts`). Claves de
consulta y de almacenamiento: `lib/query-keys.ts` y `lib/storage-keys.ts`. Estados de columnas: `shared/status.ts`.
Los plurales usan `pluralizeEs`; `check:field-rules` lo vigila tambien en `pages/play.tsx` y `admin-play.tsx`. Microsoft Clarity no graba `/panel` ni a administradores; los emails extra van en `VITE_CLARITY_EXCLUDED_EMAILS`.

## Dominio y analitica

El dominio (`pichanguito.com`) sale de `shared/site.ts`; no escribirlo en otro archivo (excepcion: `AndroidManifest.xml`). Clarity y
Meta Pixel se activan con `VITE_CLARITY_ID` y `VITE_META_PIXEL_ID`; estan **en pausa** (sin ID) hasta tener cuentas nuevas.

## Archivos subidos (Cloudflare R2)

Comprobantes, portadas y fotos van al bucket privado `pichanguito-uploads` de Cloudflare R2 cuando existen las variables `R2_*`
(`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT` sin el nombre del bucket, `R2_BUCKET_NAME`), en Railway y en `.env`. El
servidor los entrega por `/objects/uploads/<id>` (`server/object_storage`), asi que el bucket no necesita acceso publico. Sin esas
variables se escriben en `uploads/` del disco: en Railway ese disco se borra en cada despliegue (asi se perdieron comprobantes el
2026-12-06) y, como la base es compartida, un archivo subido en una maquina no existe en la otra. El bucket `miltareas-storage` y su
token son del proyecto anterior: no usarlos.

## Chats de pichangas

El modulo antiguo `client/src/components/chat/` (y su README) se elimino con el modulo de tutorias. Los chats vigentes son uno por pichanga
mas un chat general: `components/pichangas/chat-panel.tsx` (burbujas y envio), `match-chat.tsx` y `chats-view.tsx` (lista + conversacion), rutas `/play/chats*`.

## Autenticacion y contrasenas

Reglas de seguridad vigentes (`server/auth-security.ts`; pruebas: `npx tsx --test tests/auth-security.test.ts`):
- **No existe contrasena por defecto.** `createUser` sin clave deja `users.password = NULL` (igual que Google) y la columna no tiene
  `DEFAULT` (migrations/024). Antes toda cuenta creada por el admin recibia `123456`: 138 de 190 cuentas la tenian. `/api/auth/login`
  rechaza `123456` aunque coincida con el hash. `passwordProblem()` (minimo 6, lista de claves comunes) se aplica en registro,
  activacion, cambio de contrasena y `PATCH /api/admin/users/:id/password`.
- **Un solo error de login**: "El correo o la contraseña no coinciden" para cuenta inexistente, clave incorrecta, cuenta de Google o sin
  activar (no revela que correos existen; siempre se corre un scrypt para igualar tiempos). Los bloqueos de cuenta (403) solo
  aparecen con la clave correcta.
- **Limitacion de intentos** (en memoria: vale con UNA sola instancia; ver "Escalar a varias instancias" abajo): login 8 fallos por IP+correo y
  40 por IP cada 15 min; registro 10/h; pedir enlace 5/h por IP+correo y 20/h por IP; activar 10 y cambiar contrasena 10 cada 15 min.
- **Definir o restablecer contrasena = enlace de un solo uso por correo (Resend)**: `POST /api/auth/request-activation` (respuesta
  siempre igual) y `POST /api/auth/activate`, pagina `/activate-account?token=`. En la base solo se guarda el SHA-256 del token
  (`users.activation_token_hash`), vence a las 24 h y se canjea en un solo UPDATE. Las cuentas que crea el admin (agente, host,
  jugador) sin clave reciben ese correo; `/forgot-password` usa el mismo flujo y sirve tambien para cuentas sin cuenta en Supabase.
- **Escalar a varias instancias (pendiente, anotado 2026-10-21)**: los contadores de `server/auth-security.ts` viven en la memoria de cada
  proceso; con N instancias el limite real seria N veces mayor y se reinicia al desplegar. Al escalar: agregar Redis,
  `npm i rate-limit-redis ioredis` y pasar `store: new RedisStore({ sendCommand: (...args) => redis.call(...args) })` a cada
  `rateLimit({...})` (un `prefix` distinto por limitador). Mismo cambio para el dedupe de `error-logger.ts` si importa entre instancias.
- **El registro guarda la contrasena elegida** (antes la ignoraba y quedaba la de por defecto).
- Datos personales: el correo,
  WhatsApp, IP y similares salen unicamente por `/api/admin/*`. `res.json` oculta `password` y los campos de activacion.
- Pendiente de datos: las 138 cuentas con el hash viejo siguen en la base (el login ya las rechaza). `scripts/invalidate-default-passwords.ts`
  las deja en NULL (simulacro por defecto, `--apply` para escribir).

## Impersonacion del super admin ("Ver como")

`server/superadmin.ts` + reglas puras en `server/superadmin-rules.ts` (pruebas: `npx tsx --test tests/impersonation.test.ts` y `npm run test:e2e:impersonation`, que se niega a correr fuera de la rama dev). Decision vigente: **solo ver**.
- Auditoria: `GET /api/admin/audit-log` (la pantalla `/dashboard/audit` se elimino; solo el super admin con su propia sesion; sin rutas para editar ni borrar). Las lecturas de chats y pagos se registran como `read`, una vez cada 10 min por ruta (`shouldAuditRead`).
- Toda escritura se bloquea por defecto (403), tambien perfil y partidos. Una ruta nueva queda bloqueada sola; si es un POST que no escribe, agregarla a `ALLOWED_WHILE_IMPERSONATING`.
- Efectos de abrir algo (marcar leido, descargado, vistas) van en `SILENT_WHILE_IMPERSONATING`: responden OK sin escribir.
- Iniciar y terminar exigen mismo `Origin` (la cookie es `SameSite=None` en produccion).
- Vence a los 30 min (`IMPERSONATION_MAX_MS`): el servidor vuelve a la cuenta del admin y el banner limpia el estado local. "Cerrar sesión" tambien vuelve al admin. Todo cierre registra `impersonate_end` con `detail.reason`.
- Cambiar de cuenta recarga las demas pestanas (`BroadcastChannel` en `lib/impersonation.ts`). Sin WebSocket: el chat consulta cada 30 s (`chatPollInterval`).
- `registerSuperadmin` debe seguir antes de cualquier otra ruta `/api`.
- Exige la tabla `superadmin_audit_log` (migrations/025): sin ella no inicia ("No se pudo registrar la auditoría"). El servidor la crea al arrancar si falta (`AUDIT_TABLE_DDL`). `npm start` no aplica el resto de migraciones: hay que correrlas a mano tambien en la base de produccion.

## Registro de errores del servidor

Tabla `error_logs` (migrations/023) + `server/middleware/error-logger.ts`. Se consulta por API (el panel `/dashboard/errors` se elimino): `GET /api/admin/error-logs` y `PATCH /api/admin/error-logs/:id` responden 401/403 a quien no es administrador. Captura en tres capas:
- `errorCapture` (middleware, despues de la sesion): registra TODA respuesta 5xx al terminar. Casi todos los endpoints atrapan su
  error y responden 500 sin llamar a `next(err)`, asi que recupera el `Error` real que el endpoint imprimio con `console.error`
  (AsyncLocalStorage) y, si no hay, el mensaje del JSON. Para que el stack llegue al registro, el `catch` debe hacer
  `console.error("[METODO /ruta] error:", error)` (el objeto, no `error.message`) antes de responder 5xx: todos los de
  `server/routes.ts` ya lo hacen y `scripts/check-catch-logging.mjs` (parte de `check:tokens`) falla si aparece uno sin imprimir.
- `errorHandler` (`next(err)`) y `installProcessErrorLogging` (excepciones no capturadas y promesas rechazadas, nivel `critical`).
- `logError({ error, req, level })`: registro manual desde cualquier endpoint. Nunca lanza.
Antes de guardar, `redact()` quita correos, JWT, secretos, cadenas de conexion y numeros de 9+ digitos; la ruta se guarda sin query
string; el mismo error en la misma ruta no se repite durante 1 minuto. 4xx y 404 no se registran. No guardar cuerpos de peticion.
Niveles: `error` (5xx), `warning` (manual), `critical` (proceso).
Pruebas: `npx tsx --test tests/error-logger.test.ts`.

## Despliegue en Vercel

Guia completa y variables: `docs/DESPLIEGUE_VERCEL.md` y `.env.example`. Resumen: `vercel.json` ejecuta `scripts/build-vercel.mjs`, que arma `.vercel/output`
(cliente estatico + el servidor de Express empaquetado con esbuild como funcion, entrada `server/vercel-handler.ts`). Con `VERCEL` definido el servidor
no abre puerto ni WebSockets (sin presencia en linea), las tareas programadas van por `/api/cron/jobs` (exige `CRON_SECRET`), el disco es de solo
lectura (las subidas exigen R2) y las migraciones de arranque solo corren con `RUN_MIGRATIONS=1`. No construir en Windows para `--prebuilt`: sharp trae
binarios nativos de Linux. Nunca versionar cookies, `uploads/` ni `.env`: el repositorio es publico.

## Levantar servidor local (Windows / Git Bash)

`npm run dev` funciona en Windows. El script es
`cross-env NODE_ENV=development tsx --env-file=.env server/index.ts`:
`cross-env` (devDependency) resuelve `VAR=valor cmd` en cmd.exe, y
`--env-file=.env` (loader nativo de Node) carga el `.env` sin pasar por shell.

No cargar `.env` con `source .env` — `DATABASE_URL` contiene
`&channel_binding=require` sin comillas. Bash interpreta ese `&` como
operador de background: corta el valor ahi, la asignacion real queda en un
subshell y no persiste al shell padre. Resultado: `DATABASE_URL must be set`
aunque el archivo tenga el valor correcto.

`NODE_ENV=development` debe ir explicito: `server/routes.ts` compara
`process.env.NODE_ENV === 'development'` literal (`app.get("env")` en
`server/index.ts` si cae a `development` por defecto, pero esa comparacion no).

```bash
npm run dev
```

Sirve en `http://localhost:5000`. Si falla con `EADDRINUSE`, queda un
servidor viejo en el puerto 5000 (matar el proceso que lo escucha:
`netstat -ano | grep :5000` + `taskkill //PID <pid> //F`).

## PWA / service worker en dev

El proyecto registra un `service-worker.js`. Si el navegador muestra pantalla
blanca (root sin hijos) pero no hay error en consola ni en red, probar antes
de asumir bug de codigo:

1. `location.reload()` real desde consola del tab (no solo el tool de
   navegacion del agente — puede quedarse en bfcache de un intento previo,
   p.ej. de un intento previo cuando el server todavia no habia levantado).
2. Si sigue en blanco: `navigator.serviceWorker.getRegistrations()` +
   `unregister()` + `caches.keys()` + `caches.delete()`, despues recargar.

## Testing UI / E2E / IndexedDB

Playwright es herramienta oficial para pruebas de UI, flujos E2E, y
verificacion de IndexedDB (persistencia de cache de React Query, etc).
Instalado como devDependency permanente (`npm install -D playwright` +
`npx playwright install chromium`).

Patron para verificar IndexedDB (no hay `chromium-cli` ni otro driver de
navegador en este entorno):

```js
const { chromium } = require('playwright');
const browser = await chromium.launch();
// El trigger de cuenta (data-testid="header-profile") puede aparecer 2 veces (movil y sidebar): usar `.first()`.
// Sesion de prueba SIN contrasena: dev-login (solo desarrollo; 404 en produccion). La clave "123456" ya NO inicia sesion.
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await ctx.request.post('http://localhost:5000/api/auth/dev-login', { data: { email: 'miltareaslatam@gmail.com' } });
await page.goto('http://localhost:5000/play', { waitUntil: 'networkidle' });
// leer IndexedDB via page.evaluate() con indexedDB.databases() +
// transaction/getAll — ver historial de conversacion para script completo.
```

Scripts de prueba van con extension `.cjs` (repo tiene `"type": "module"`,
`require()` no funciona en `.js` plano) y se borran despues de usarlos —
no se commitean scripts de verificacion puntual.

Cuentas de prueba: cualquier correo existente en la base de dev, con `dev-login` (ver `server/mock-pichangas.ts`).
**La contrasena `123456` ya no inicia sesion** (bloqueada en el servidor desde 2026-10-21, ver "Autenticacion y contrasenas"):
en pruebas se entra con `POST /api/auth/dev-login` `{ email }` (patron de arriba). Los limites de intentos son por IP + correo y se
reinician al reiniciar el servidor.


La base de `.env` es una Neon (`neondb`) compartida con datos reales
(~180 usuarios), no una base de desarrollo aislada. No registrar cuentas
nuevas desde pruebas E2E: el registro escribe ahi y ademas llama a
`supabase.signUp`, que deja un usuario en Supabase Auth imposible de borrar
desde el codigo. Si una prueba crea una cuenta, borrarla al terminar.

## Resuelto: rebote intermitente a /login tras autenticar

Sintoma: tras login exitoso (`/api/auth/login` 200), la app navegaba
brevemente fuera de `/login` y rebotaba de vuelta, sin ningun llamado de
red visible entre medio (no era un 401 nuevo).

Causa raiz real (confirmada leyendo `login.tsx` + `queryClient.ts` +
`App.tsx`, reproducida y verificada con Playwright — la sospecha inicial de
"invalidacion de sesion" o "401 sin retry" era secundaria, no la causa
dominante):

`login.tsx` hacia `queryClient.clear()` seguido de un **hard reload**
(`window.location.href = '/'`). El `clear()` dispara una escritura a
IndexedDB via `PersistQueryClientProvider`, pero esa escritura esta
throttled (~1000ms, ver `@tanstack/query-async-storage-persister`). El
reload duro no espera ese flush: la pagina nueva rehidrata desde
IndexedDB la snapshot **anterior al login** (el `/api/user/current` = null
que la propia pagina de `/login` habia cacheado *antes* de autenticar), y
como cae dentro del `staleTime` (5 min), React Query la sirve como "fresca"
sin refetch. La pantalla de entrada (`play.tsx` hoy; `home.tsx`/`admin-dashboard.tsx` ya no existen) ve `currentUser === null` al
instante y redirige a `/login` — de ahi el rebote sin ninguna llamada de
red visible.

Fix (`client/src/pages/login.tsx`, tanto `loginMutation.onSuccess` como
`handleTestLogin`): sin reload. `queryClient.clear()` +
`queryClient.setQueryData(["/api/user/current"], data.user)` +
`setLocation(...)` (wouter, client-side). Al no recargar, no hay
restauracion desde IndexedDB que pueda pisar el estado recien logueado.

Ademas, se endurecieron dos puntos por las dudas (no eran la causa
dominante, pero son fragiles igual):
- `server/routes.ts` (`/api/auth/login` y `/api/auth/dev-login`): si
  `req.session.save()` falla, ahora responde 500 en vez de 200 silencioso
  (antes solo loggeaba el error y seguia).
- `client/src/lib/queryClient.ts` (`getQueryFn`): un 401 en
  `/api/user/current` hace un reintento con 400ms de espera antes de
  resolver `null` — antes un 401 transitorio era indistinguible de logout
  real y el `retry: 1` global nunca aplicaba (solo reintenta en throw, no
  en resolve).

Verificado con Playwright: 5 logins secuenciales + 8 en paralelo (fresh
`browser.newContext()` cada uno, cuentas reales alternadas),
0/13 rebotes post-fix (antes del fix de `login.tsx`: 5/5 secuenciales
rebotaban).

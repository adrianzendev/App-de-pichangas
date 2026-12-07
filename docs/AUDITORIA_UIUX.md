# Auditoría UI/UX — Pichanguito (`/play`)

Fecha: 2026-11-29. Auditoría estática del código con ui-ux-pro-max. No se ejecutó la app ni se midió contraste con herramientas; los puntos «verificar» requieren comprobación en navegador.

Revisado: `index.html`, `manifest.json`, `index.css`, `design_guidelines.md`, `play.tsx`, `night-ui.tsx`, `night-controls.tsx`, `match-card.tsx`, `button.tsx`.

## Crítico
1. **Cookies y sesiones de prueba en la raíz** (~25 archivos `*cookies*.txt`, `*_session.txt`) y `android/app/google-services.json`. Revocar sesiones, borrar, revisar historial git (`git log --all -- '*cookies*'`), rotar claves si estuvieron versionadas.
2. **Meta Pixel sin consentimiento** en `index.html`. Cargar solo tras aceptar, o diferir.
3. **Bordes de controles con contraste insuficiente**: `--night-highest #d4d4d4` sobre blanco ≈ 1.5:1; se requiere 3:1 (WCAG 1.4.11). Afecta `NightInput`, `NightChip`, `QuickPill`.

## Alto
4. Objetivos táctiles de 32px (`NightIconButton sm`, `QuickPill`, `Button compact`); objetivo 44px.
5. Texto de 12px como dato principal en `MatchCard` (hora, «Cupos», sede).
6. `<article onClick>` en la tarjeta: no es accesible por teclado; usar enlace real.
7. `WelcomeBanner` rebota con hover/tap aun con «reducir movimiento»; falta `MotionConfig reducedMotion="user"`.
8. Deuda del módulo de tutorías (proyecto anterior): rutas/páginas de tutor, `chat-fullscreen.tsx` (2.109 líneas), `admin-dashboard.tsx` (4.728). **Resuelto 2026-11-30:** código de tutorías eliminado; `chat-fullscreen` y `admin-dashboard` ya no existen.

## Medio
9. Documentación/tokens desfasados (comentarios «morado», nombres `night` en tema claro).
10. Sin modo oscuro (documentar decisión).
11. Acento negro; el amarillo de marca no aparece en los tokens.
12. Filtros no persisten en URL (`savedFilters` en módulo).
13. Buscador sin etiqueta visible (aceptable; verificar botón de borrar).
14. Sin `aria-live` con el conteo de resultados.
15. «Inscrito» vs «Unirme» ambiguo con pago pendiente.

## Bajo
16. Skeletons `h-72` no coinciden con la tarjeta (CLS).
17. Metas PWA duplicadas; `black-translucent` con tema claro.
18. Autoalojar Manrope.
19. Jerarquía de la tarjeta: fecha, cupos y precio pesan igual.
20. Estados vacíos/error: asegurar acción de recuperación.

## Fortalezas a conservar
Tokens atómicos + scripts `check:*` en CI; `viewport-fit=cover`; campo 48px/16px; `aria-label` obligatorio en botones de icono; `aria-pressed`, `aria-busy`; bloque global `prefers-reduced-motion`.

## Plan
| Fase | Trabajo | Esfuerzo |
|---|---|---|
| 0 | Revocar/borrar cookies, historial git, rotar claves (1) | 1–2 h |
| 1 | Consentimiento Pixel (2), borde 3:1 (3), táctil 44px (4), `MotionConfig` (7) | 1–2 d |
| 2 | Tarjeta como enlace (6), tamaños de texto (5), filtros en URL (12), `aria-live` (14) | 2–3 d |
| 3 | Retirar código de tutor (8, resuelto 2026-11-30), renombrar tokens (9), acento amarillo (11) | 3–5 d |
| 4 | Modo oscuro (10), fuente propia (18), skeletons (16), pruebas axe | 3–4 d |

## Avance
- **Fase 1 (hecha 2026-11-29):** consentimiento Pixel/Clarity, token `--night-border`, zonas táctiles ampliadas, `MotionConfig`.
- **Fase 2 (hecha 2026-11-29):** textos de la tarjeta a 14px, `aria-label` descriptivo en el botón de la tarjeta (un solo punto de foco por tarjeta), filtros en la URL (`?distrito=&dia=&formato=&nivel=&genero=&q=&ciudad=`), conteo con `role="status"`.
- **Fase 0 (2026-11-29):** las cookies/sesiones nunca estuvieron en git; 46 archivos movidos a `../_archivo-sesiones-prueba/`. Rama `tema-morado-tur-limpio` con HEAD roto (sin commits).
- **Fase 3 (parcial, 2026-11-29):** logo amarillo nuevo (hoy `client/public/landing/logo.png` vía `client/src/components/brand-logo.tsx`; el anterior en `../_archivo-sesiones-prueba/logo-anterior/`), tokens `--brand`, `--brand-strong`, `--brand-on` (CTA amarillo con texto negro), sombras neutras. **Pendiente:** ilustraciones moradas de `client/public/brand/` (balón, invitado, sin-mensajes, sin-partidos) y favicon/iconos PWA; retirar el código del módulo de tutorías (decisión de negocio); renombrar tokens `night`.
- **Pago manual (2026-11-29):** `migrations/033_match_receipts.sql` (aplicada en dev), endpoints `/api/matches/:id/receipt`, `/api/pichangas/payment-accounts`, `/api/admin/pichangas/receipts*`; pantalla de pago con pestañas Yape / Manual (`match-checkout.tsx`), sección Pagos en `/panel/payments`; las cuentas se administran en `/dashboard/bank_accounts` (ya existía). Probado con Playwright: subir comprobante, quedar "en verificación", aprobar desde admin.
- **Estilo plano (2026-11-29):** tarjetas grises sin borde (`surface.tsx`), campos y chips rellenos, menu activo negro, "Unirme" negro (`pitch-solid`), cupos en negro. Base: tablero "Relleno plano (flat)" del lienzo. Contraste de bordes (--night-border) ya no se usa en campos/chips.

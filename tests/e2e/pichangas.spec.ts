import { test, expect, chromium, request as pwRequest, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";

// Flujos del jugador y del admin de Pichangas. Requiere `npm run dev` y las cuentas de prueba @pichangas.test (semilla de ejemplo).
// Ejecutar: ./node_modules/.bin/playwright test tests/e2e/pichangas.spec.ts
// Cada prueba limpia lo que crea (el jugador de prueba se baja del partido).

const BASE = process.env.PERF_BASE_URL ?? "http://localhost:5000";
const PLAYER = "jorge@pichangas.test";
const ADMIN = "admin@pichanguito.com";

interface Match { id: string; title: string; pricePerPlayer: string; maxPlayers: number; confirmedCount: number; venue: { name: string } }

async function loginApi(ctx: APIRequestContext, email: string) {
  const r = await ctx.post("/api/auth/dev-login", { data: { email } });
  expect(r.status(), `dev-login ${email}`).toBe(200);
}
async function freeMatch(ctx: APIRequestContext): Promise<Match> {
  const feed: Match[] = await (await ctx.get("/api/matches")).json();
  const m = feed.find((x) => x.confirmedCount < x.maxPlayers - 8 && Number(x.pricePerPlayer) > 0 && Date.parse(x.startsAt) > Date.now());
  if (!m) throw new Error("No hay un partido con entradas disponibles para probar");
  return m;
}
const slugOf = (m: Match) =>
  m.title.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + m.id.slice(0, 8);
async function myRow(ctx: APIRequestContext, m: Match) {
  const d = await (await ctx.get(`/api/matches/${m.id}`)).json();
  return d.players.find((p: { name: string }) => p.name.startsWith("Jorge")) as
    | { paid: boolean; guests: number; pendingSeats?: number; receiptStatus?: string | null; holdExpiresAt?: string | null }
    | undefined;
}
const leave = (ctx: APIRequestContext, m: Match) => ctx.delete(`/api/matches/${m.id}/join`).catch(() => undefined);
const png = () => sharp({ create: { width: 200, height: 300, channels: 3, background: "#33d" } }).png().toBuffer();

async function prepare(page: Page, context: BrowserContext) {
  await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
  await loginApi(context.request, PLAYER);
  return context.request;
}

test.describe.configure({ mode: "serial" });

test.describe("Privacidad", () => {
  test("no se carga el Pixel de Meta hasta aceptar", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const fb: string[] = [];
    page.on("request", (r) => { if (/facebook\.(com|net)/.test(r.url())) fb.push(r.url()); });
    await page.goto("/login", { waitUntil: "networkidle" });
    await expect(page.getByTestId("consent-banner")).toBeVisible();
    expect(fb).toHaveLength(0);
    await page.getByRole("button", { name: "Aceptar" }).click();
    await expect.poll(() => fb.length, { timeout: 10_000 }).toBeGreaterThan(0);
    await ctx.close();
  });
});

test.describe("Feed y tarjetas", () => {
  test("Mis entradas lista las entradas (tickets): partido, cuántas entradas y estado; al tocarla abre la entrada con el QR", async ({ page, context }) => {
    const api = await prepare(page, context);
    await loginApi(api, "luis@pichangas.test");
    await page.goto("/play/mine", { waitUntil: "networkidle" });
    const ticket = page.locator('[data-testid^="ticket-"]').first();
    await expect(ticket).toBeVisible();
    await expect(ticket.getByText(/\d+ entradas?/)).toBeVisible();
    await expect(ticket.getByText("Inscrito", { exact: true })).toBeVisible();
    await expect(page.locator('[data-testid^="match-card-"]')).toHaveCount(0); // ya no son tarjetas de partido
    await ticket.click();
    await expect(page).toHaveURL(/\/pass$/);
    // La entrada trae un acceso a los detalles del partido
    await expect(page.getByAltText("Código QR de tu entrada")).toBeVisible();
    // si la entrada abre el aviso de nombres de invitados, se cierra
    if (await page.getByRole("dialog").isVisible()) { await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toBeHidden(); }
    await page.getByRole("button", { name: "Detalles" }).click();
    await expect(page).not.toHaveURL(/\/pass$/);
  });

  test("las tarjetas del feed no llevan botones: toda la tarjeta abre el detalle", async ({ page, context }) => {
    const api = await prepare(page, context);
    await loginApi(api, "luis@pichangas.test");
    await page.goto("/play", { waitUntil: "networkidle" });
    const card = page.locator('[data-testid^="match-card-"]').first();
    await expect(card).toBeVisible();
    // Un solo boton: la capa que cubre la tarjeta entera ("Ver <partido>, <cancha>"); no hay acciones sueltas dentro.
    await expect(card.getByRole("button")).toHaveCount(1);
    await expect(card.getByRole("button", { name: /^Ver / })).toHaveCount(1);
  });

  test("el feed tiene pildoras Próximos / Historial y el historial trae las pichangas ya terminadas", async ({ page, context }) => {
    const api = await prepare(page, context);
    await loginApi(api, "luis@pichangas.test");
    const past: { title: string }[] = await (await api.get("/api/matches?history=1&city=Lima")).json();
    expect(past.length).toBeGreaterThan(0);
    await page.goto("/play", { waitUntil: "networkidle" });
    for (const name of ["Próximos", "Historial"]) await expect(page.getByRole("tab", { name: new RegExp(`^${name}`) })).toBeVisible();
    await page.getByRole("tab", { name: /^Historial/ }).click();
    await expect(page.getByText(past[0].title).first()).toBeVisible();
    await expect(page.getByText("Finalizado").first()).toBeVisible();
    // Las disponibles no incluyen las que ya terminaron
    const feed: { title: string }[] = await (await api.get("/api/matches")).json();
    expect(feed.some((m) => m.title === past[0].title)).toBe(false);
    // Ni las que ya empezaron (en juego): no admiten inscripciones, van al historial
    const feedFull: { startsAt: string }[] = await (await api.get("/api/matches")).json();
    expect(feedFull.every((m) => Date.parse(m.startsAt) > Date.now())).toBe(true);
    const history: { startsAt: string }[] = await (await api.get("/api/matches?history=1")).json();
    expect(history.every((m) => Date.parse(m.startsAt) <= Date.now())).toBe(true);
  });

  test("la entrada muestra la franja de cuenta regresiva y la entrada con QR", async ({ page, context }) => {
    const api = await prepare(page, context);
    await loginApi(api, "luis@pichangas.test");
    const mine: { id: string; playerPaid?: boolean }[] = await (await api.get("/api/matches/mine")).json();
    const paid = mine.find((m) => m.playerPaid);
    test.skip(!paid, "Valeria no tiene un partido pagado");
    await page.goto(`/play/${paid!.id}/pass`, { waitUntil: "networkidle" });
    await expect(page.getByRole("region", { name: "Tu entrada" })).toBeVisible();
    await expect(page.getByAltText("Código QR de tu entrada")).toBeVisible();
    await expect(page.getByRole("timer").first()).toBeVisible();
  });
});

test.describe("Detalle del partido", () => {
  test("«Volver» lleva a Explorar si el detalle se abrio por enlace directo (movil)", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const api = await prepare(page, ctx);
    const m = await freeMatch(api);
    await page.goto("/play/mine", { waitUntil: "networkidle" });
    await page.goto(`/play/${slugOf(m)}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Volver" }).click();
    await expect(page).toHaveURL(/\/play$/);
    await ctx.close();
  });

  test("«Cómo llegar» abre Google Maps", async ({ page, context }) => {
    const api = await prepare(page, context);
    const m = await freeMatch(api);
    await page.goto(`/play/${slugOf(m)}`, { waitUntil: "networkidle" });
    const link = page.getByRole("link", { name: /Cómo llegar/ }).first();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/search\//);
    await expect(link).toHaveAttribute("target", "_blank");
  });

  test("al marcar entradas: la primera sale con mi foto y nombre; las demás, como «Invitado»", async ({ page, context }) => {
    const api = await prepare(page, context);
    const m = await freeMatch(api);
    await leave(api, m);
    await page.goto(`/play/${slugOf(m)}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: /Disponible/ }).first()).toBeVisible();
    await page.getByRole("button", { name: /Disponible/ }).nth(2).click(); // marca de la primera a la tercera
    await expect(page.getByText(/\(tú\)/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Invitado/ })).toHaveCount(2);
    await expect(page.getByRole("button", { name: /^\d+\s*Reservar$/ })).toHaveCount(0);
  });

  test("un clic en un «Invitado» de una reserva sin pagar lo quita", async ({ page, context }) => {
    const api = await prepare(page, context);
    const m = await freeMatch(api);
    await leave(api, m);
    expect((await api.post(`/api/matches/${m.id}/join`, { data: { paid: false, guests: 3 } })).status()).toBe(200);
    try {
      await page.goto(`/play/${slugOf(m)}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("button", { name: /Invitado/ })).toHaveCount(3);
      await page.getByRole("button", { name: /Invitado/ }).first().click();
      await expect.poll(async () => (await myRow(api, m))?.guests, { timeout: 10_000 }).toBe(2);
    } finally { await leave(api, m); }
  });
});

test.describe("Compra adicional (como el cine)", () => {
  test("quien ya pago puede comprar mas entradas y pagarlas con comprobante sin tocar lo pagado", async ({ page, context }) => {
    const api = await prepare(page, context);
    const m = await freeMatch(api);
    await leave(api, m);
    expect((await api.post(`/api/matches/${m.id}/join`, { data: { paid: true, guests: 0 } })).status()).toBe(200);
    try {
      await page.goto(`/play/${slugOf(m)}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("button", { name: /Ver mi entrada/ })).toHaveCount(0); // la barra del detalle ya no lo lleva
      // El plazo de pago corre desde que selecciono (no desde que abro la pantalla): antes no hay cuenta regresiva en las filas
      const reservedBefore = await page.getByText(/Reservado ·/).count(); // reservas de otros jugadores que ya hubiera
      await page.getByRole("button", { name: "Agregar una entrada" }).click();
      await expect(page.getByText(/Reservado · \d\d:\d\d/)).toHaveCount(reservedBefore + 2);
      await page.getByRole("button", { name: "Inscribir acompañantes" }).click();
      await expect(page).toHaveURL(/\/pay/);
      // Recién comprada la extra, el pago muestra el comprobante (no «Ya tienes tu entrada»)
      await expect(page.getByText("Ya tienes tu entrada")).toHaveCount(0);
      let row = await myRow(api, m);
      expect(row).toMatchObject({ paid: true, guests: 2, pendingSeats: 2 });
      await expect(page.getByText(new RegExp(`S/ ${(Number(m.pricePerPlayer) * 2).toFixed(2)}`)).first()).toBeVisible();
      // Solo hay pago manual: cuenta + comprobante (sin pestañas de forma de pago).
      await expect(page.getByRole("tab", { name: "Yape" })).toHaveCount(0);
      await expect(page.getByTestId("pay-account-number")).toBeVisible();
      await expect(page.getByRole("button", { name: "Enviar comprobante" })).toBeDisabled();
    } finally { await leave(api, m); }
  });

  test("los entradas extra sin pagar se pueden cancelar y no pasan de 6 por persona", async ({ page, context }) => {
    const api = await prepare(page, context);
    const m = await freeMatch(api);
    await leave(api, m);
    await api.post(`/api/matches/${m.id}/join`, { data: { paid: true, guests: 0 } });
    try {
      expect((await api.post(`/api/matches/${m.id}/join`, { data: { extra: 3 } })).status()).toBe(200);
      expect(await myRow(api, m)).toMatchObject({ guests: 3, pendingSeats: 3 });
      expect((await api.post(`/api/matches/${m.id}/join`, { data: { extra: 0 } })).status()).toBe(200);
      expect(await myRow(api, m)).toMatchObject({ guests: 0, pendingSeats: 0 });
      // Tope de 6 por persona: 1 (tuyo) + 5 extra = 6 se permite; 1 + 6 = 7 no.
      const ok = await api.post(`/api/matches/${m.id}/join`, { data: { extra: 5 } });
      expect(ok.status()).toBe(200);
      const over2 = await api.post(`/api/matches/${m.id}/join`, { data: { extra: 6 } });
      expect([400, 409]).toContain(over2.status());
      // (extra tiene un maximo de 5 por solicitud: 6 es invalido)
    } finally { await leave(api, m); }
  });
});

test.describe("Pago manual con comprobante", () => {
  test("el jugador envia el comprobante, el admin lo rechaza, lo reenvia y el admin lo aprueba", async ({ page, context }) => {
    const api = await prepare(page, context);
    const admin = await pwRequest.newContext({ baseURL: BASE });
    await loginApi(admin, ADMIN);
    const m = await freeMatch(api);
    await leave(api, m);
    expect((await api.post(`/api/matches/${m.id}/join`, { data: { paid: false, guests: 0 } })).status()).toBe(200);
    const pendingRow = async () => {
      const list: { id: string; matchId: string; playerName: string; status: string }[] = await (await admin.get("/api/admin/pichangas/receipts")).json();
      return list.find((r) => r.matchId === m.id && r.playerName.startsWith("Jorge") && r.status === "pending");
    };
    try {
      const buf = await png();
      const up = await api.post(`/api/matches/${m.id}/receipt`, { multipart: { receipt: { name: "c.png", mimeType: "image/png", buffer: buf } } });
      expect(up.status()).toBe(200);
      expect(await myRow(api, m)).toMatchObject({ paid: false, receiptStatus: "pending", holdExpiresAt: null });

      // el admin lo ve en Pagos y lo rechaza
      let row = await pendingRow();
      expect(row, "el comprobante aparece como pendiente en el admin").toBeTruthy();
      expect((await admin.post(`/api/admin/pichangas/receipts/${row!.id}/reject`)).status()).toBe(200);
      const afterReject = await myRow(api, m);
      expect(afterReject).toMatchObject({ paid: false, receiptStatus: "rejected" });
      expect(afterReject?.holdExpiresAt, "al rechazar se reinicia el plazo para reenviar").toBeTruthy();

      // reenvia y el admin aprueba
      const up2 = await api.post(`/api/matches/${m.id}/receipt`, { multipart: { receipt: { name: "c2.png", mimeType: "image/png", buffer: buf } } });
      expect(up2.status()).toBe(200);
      row = await pendingRow();
      expect(row).toBeTruthy();
      expect((await admin.post(`/api/admin/pichangas/receipts/${row!.id}/approve`)).status()).toBe(200);
      expect(await myRow(api, m)).toMatchObject({ paid: true, receiptStatus: null });
    } finally {
      await leave(api, m);
      await admin.dispose();
    }
  });

  test("la pantalla de pago Manual muestra la cuenta y exige adjuntar la imagen", async ({ page, context }) => {
    const api = await prepare(page, context);
    const m = await freeMatch(api);
    await leave(api, m);
    try {
      await page.goto(`/play/${slugOf(m)}/pay`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Transfiere" })).toBeVisible();
      await expect(page.getByTestId("pay-account-number")).toBeVisible();
      const send = page.getByRole("button", { name: "Enviar comprobante" });
      await expect(send).toBeDisabled();
      await page.getByTestId("input-receipt").setInputFiles({ name: "yape.png", mimeType: "image/png", buffer: await png() });
      await expect(send).toBeEnabled();
      await send.click();
      await expect(page.getByText("Estamos verificando tu pago")).toBeVisible({ timeout: 15_000 });
    } finally { await leave(api, m); }
  });
});

test.describe("Perfil de jugador", () => {
  test("guarda alias, sexo, región, provincia, distrito y bio; rechaza un sexo inválido", async ({ page, context }) => {
    const api = await prepare(page, context);
    await loginApi(api, "luis@pichangas.test");
    const before = await (await api.get("/api/player/profile")).json();
    try {
      const put = await api.put("/api/player/profile", { data: { birthDate: before.birthDate, position: before.position, alias: "Lucho", gender: "hombre", region: "Cusco", province: "Cusco", district: "San Jerónimo", bio: "Juego de central." } });
      expect(put.status()).toBe(200);
      const saved = await (await api.get("/api/player/profile")).json();
      expect(saved).toMatchObject({ alias: "Lucho", gender: "hombre", region: "Cusco", province: "Cusco", district: "San Jerónimo", bio: "Juego de central." });
      expect((await api.put("/api/player/profile", { data: { position: null, gender: "x" } })).status()).toBe(400);
      // El formulario los muestra
      await page.goto("/play/profile", { waitUntil: "networkidle" });
      await expect(page.getByLabel("Alias (opcional)")).toHaveValue("Lucho");
      await expect(page.getByLabel("Distrito (opcional)")).toHaveValue("San Jerónimo");
      await expect(page.getByLabel("Bio (opcional)")).toHaveValue("Juego de central.");
    } finally {
      await api.put("/api/player/profile", { data: { birthDate: before.birthDate, position: before.position, alias: null, gender: null, region: null, province: null, district: null, bio: null } });
    }
  });
});

test.describe("Anfitrión", () => {
  const HOST = "carlos@pichangas.test";

  test("el panel de anfitrión es solo para anfitriones y trae estadísticas y sus partidos", async ({ context }) => {
    const player = await context.browser()!.newContext({ baseURL: "http://localhost:5000" });
    await loginApi(player.request, PLAYER);
    expect((await player.request.get("/api/host/dashboard")).status()).toBe(403);
    await player.close();
    await loginApi(context.request, HOST);
    const r = await context.request.get("/api/host/dashboard");
    expect(r.status()).toBe(200);
    const d = await r.json();
    expect(d.stats.total).toBe(d.matches.length);
    expect(d.matches.every((m: { organizerName: string }) => m.organizerName.startsWith("Carlos"))).toBe(true);
  });

  test("menú sin «Mis entradas», «Mis partidos» como inicio y perfil de anfitrión distinto del de jugador", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, HOST);
    await page.goto("/play/host", { waitUntil: "networkidle" });
    const nav = page.getByRole("complementary", { name: "Menú principal" });
    await expect(nav.getByRole("button", { name: "Mis partidos" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Mis entradas" })).toHaveCount(0);
    await expect(page.getByTestId("host-stats")).toBeVisible();
    await expect(page.getByRole("tab", { name: /Próximos/ })).toBeVisible();
    // «Mis entradas» redirige al panel
    await page.goto("/play/mine", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/play\/host$/);
    // Perfil: presentación, sin fecha de nacimiento ni posición
    await page.goto("/play/profile", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Perfil de anfitrión", exact: true })).toBeVisible();
    await expect(page.getByLabel("Presentación (opcional)")).toBeVisible();
    await expect(page.getByText("Fecha de nacimiento")).toHaveCount(0);
    await expect(page.getByText("Posición", { exact: true })).toHaveCount(0);
    // La presentación se guarda y se muestra en el detalle de sus partidos
    const text = `Anfitrión de prueba ${Date.now()}`;
    await page.getByLabel("Presentación (opcional)").fill(text);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Perfil actualizado", { exact: true })).toBeVisible({ timeout: 15_000 });
    const mine = await (await context.request.get("/api/host/dashboard")).json();
    const m = mine.matches.find((x: { status: string }) => x.status !== "cancelled");
    const detail = await (await context.request.get(`/api/matches/${m.id}`)).json();
    expect(detail.organizerBio).toBe(text);
    await context.request.put("/api/host/profile", { data: { bio: null } });
  });
});

test.describe("Panel de administracion", () => {
  test("Partidos: el admin guarda un partido con portadas de /venues/ (cambiar entradas no falla por las fotos)", async ({ context }) => {
    await loginApi(context.request, ADMIN);
    const all: { id: string; title: string; description: string | null; startsAt: string; durationMinutes: number; format: string; level: string; gender: string; maxPlayers: number; pricePerPlayer: string; venue: { id: string } }[] =
      await (await context.request.get("/api/admin/pichangas/matches")).json();
    const m = all.find((x) => x.maxPlayers >= 10)!;
    const body = { venueId: m.venue.id, title: m.title, description: m.description, startsAt: m.startsAt, durationMinutes: m.durationMinutes, format: m.format, level: m.level, gender: m.gender, maxPlayers: m.maxPlayers, pricePerPlayer: Number(m.pricePerPlayer), photos: ["/venues/estadio-municipal.jpg"] };
    const r = await context.request.patch(`/api/admin/pichangas/matches/${m.id}`, { data: body });
    expect(r.status(), await r.text()).toBe(200);
  });

  test("Usuarios: perfil de jugador y de anfitrión son distintos; el WhatsApp solo admite números", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    const email = `perfiles-${Date.now()}@pichangas.test`;
    const created = await context.request.post("/api/admin/pichangas/players", { data: { name: "Prueba Perfiles", email, whatsapp: null, birthDate: "1995-06-15", position: "portero", isHost: true } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    try {
      // Jugador: año de nacimiento y posición; sin el perfil de anfitrión
      await page.goto(`/panel/players/${id.slice(0, 8)}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Editar jugador" })).toBeVisible();
      await expect(page.getByLabel("Fecha de nacimiento (opcional)")).toHaveValue("1995-06-15");
      await expect(page.getByLabel("Edad (opcional)")).toHaveCount(0);
      await expect(page.getByText("Perfil de anfitrión")).toHaveCount(0);
      // WhatsApp: las letras no entran
      const wa = page.getByLabel("WhatsApp (opcional)");
      await wa.fill("+51ADSDASD987");
      await expect(wa).toHaveValue("+51987");
      // Anfitrión: su propio perfil, sin año de nacimiento ni posición
      await page.goto(`/panel/hosts/${id.slice(0, 8)}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Editar anfitrión" })).toBeVisible();
      await expect(page.getByText("Perfil de anfitrión").first()).toBeVisible();
      await expect(page.getByLabel("Fecha de nacimiento (opcional)")).toHaveCount(0);
      await expect(page.getByText("Posición")).toHaveCount(0);
      // El servidor también rechaza letras
      const bad = await context.request.patch(`/api/admin/pichangas/players/${id}`, { data: { name: "Prueba Perfiles", email, whatsapp: "51abc" } });
      expect(bad.status()).toBe(400);
    } finally { await context.request.delete(`/api/admin/pichangas/players/${id}`); }
  });

  test("Usuarios: el admin cambia la foto de perfil desde la edición del jugador", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    const email = `foto-${Date.now()}@pichangas.test`;
    const created = await context.request.post("/api/admin/pichangas/players", { data: { name: "Prueba Foto", email, whatsapp: null } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    try {
      await page.goto(`/panel/players/${id.slice(0, 8)}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Editar jugador" })).toBeVisible();
      await page.getByTestId("input-player-photo").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: await png() });
      await expect(page.getByText("Foto actualizada", { exact: true })).toBeVisible({ timeout: 15_000 });
      const list: { id: string; avatar: string | null }[] = await (await context.request.get("/api/admin/pichangas/players")).json();
      expect(list.find((p) => p.id === id)?.avatar).toMatch(/\/uploads\/pichangas\/.+\.jpg$|\/objects\//);
    } finally { await context.request.delete(`/api/admin/pichangas/players/${id}`); }
  });

  test("Guardametas: tabla en Usuarios y guantes junto al nombre en la plantilla", async ({ page, context, browser }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    // Un jugador de prueba marca su posicion como guardameta
    const gk = await browser.newContext({ baseURL: "http://localhost:5000" });
    await loginApi(gk.request, "frank@pichangas.test");
    expect((await gk.request.put("/api/player/profile", { data: { birthDate: "1995-06-15", position: "portero" } })).status()).toBe(200);
    try {
      await loginApi(context.request, ADMIN);
      await page.goto("/panel/goalkeepers", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Guardametas", level: 1 })).toBeVisible();
      const row = page.getByRole("row", { name: /Frank/ });
      await expect(row).toBeVisible();
      await expect(row.getByRole("img", { name: "Guardameta" })).toBeVisible();
      // En la lista general de jugadores también lleva los guantes
      await page.goto("/panel/players", { waitUntil: "networkidle" });
      await expect(page.getByRole("row", { name: /Frank/ }).getByRole("img", { name: "Guardameta" })).toBeVisible();
    } finally {
      await gk.request.put("/api/player/profile", { data: { birthDate: "1995-06-15", position: null } });
      await gk.close();
    }
  });

  test("Partidos: un clic en la fila abre la edición como página (URL con el id), no como modal", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    const all: { id: string; title: string }[] = await (await context.request.get("/api/admin/pichangas/matches")).json();
    const target = all[0];
    const short = target.id.slice(0, 8);
    await page.goto("/panel/matches", { waitUntil: "networkidle" });
    await page.getByTestId("admin-match-search").fill(short);
    await page.getByTestId(`admin-match-${target.id}`).locator("td").first().click();
    await expect(page).toHaveURL(new RegExp(`/panel/matches/${short}$`));
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Editar partido" })).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    // Abrir el enlace directo también funciona, y "Volver" regresa a la lista
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Editar partido" })).toBeVisible();
    await page.getByRole("button", { name: "Volver a la lista" }).click();
    await expect(page).toHaveURL(/\/panel\/matches$/);
  });

  test("Cuentas: «Nueva cuenta» abre una página (/panel/accounts/new)", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    await page.goto("/panel/accounts", { waitUntil: "networkidle" });
    await page.getByTestId("admin-account-new").dispatchEvent("click"); // el boton de columnas (solo dev) cubre la esquina
    await expect(page).toHaveURL(/\/panel\/accounts\/new$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("admin-account-form")).toBeVisible();
  });

  test("Partidos: la lupa busca por el id corto del enlace", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    const all: { id: string; title: string }[] = await (await context.request.get("/api/admin/pichangas/matches")).json();
    const target = all[0];
    await page.goto("/panel/matches", { waitUntil: "networkidle" });
    await page.getByTestId("admin-match-search").fill(target.id.slice(0, 8));
    await expect(page.getByTestId(`admin-match-${target.id}`)).toBeVisible();
    await expect(page.getByText(`ID ${target.id.slice(0, 8)}`).first()).toBeVisible();
    await page.getByTestId("admin-match-search").fill("zzzz-no-existe");
    await expect(page.getByTestId(`admin-match-${target.id}`)).toHaveCount(0);
  });

  test("Cuentas de pago: lista las cuentas y ofrece crear una", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    await page.goto("/panel/accounts", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Cuentas de pago" })).toBeVisible();
    await expect(page.getByTestId("admin-account-new")).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("Usuarios: el submenu tiene Jugadores, Anfitriones, Guardametas y Administradores y se abre solo en su pantalla", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    await page.goto("/panel", { waitUntil: "networkidle" });
    await expect(page.locator("#submenu-users")).toHaveCount(0);
    await page.getByRole("button", { name: "Usuarios" }).click();
    await expect(page.locator("#submenu-users button")).toHaveText(["Jugadores", "Anfitriones", "Guardametas", "Administradores"]);
    await page.getByRole("button", { name: "Administradores" }).click();
    await expect(page).toHaveURL(new RegExp("/panel/admins"));
    await expect(page.getByRole("heading", { name: "Administradores" })).toBeVisible();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#submenu-users")).toHaveCount(1);
  });

  test("Pagos: la seccion carga y enlaza a las cuentas", async ({ page, context }) => {
    await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
    await loginApi(context.request, ADMIN);
    await page.goto("/panel/payments", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Pagos" })).toBeVisible();
    await expect(page.getByTestId("admin-payment-accounts-link")).toHaveAttribute("href", "/panel/accounts");
  });
});

// Playwright oculta las barras de scroll por defecto: estas pruebas lanzan su propio navegador con barras reales.
test.describe("Diseno sin saltos", () => {
  async function conBarras(fn: (page: Page, ctx: BrowserContext) => Promise<void>) {
    const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: BASE });
    const page = await ctx.newPage();
    try {
      await prepare(page, ctx);
      await fn(page, ctx);
    } finally { await browser.close(); }
  }
  const asideX = (page: Page) => page.evaluate(() => Math.round(document.querySelector("aside")!.getBoundingClientRect().x));

  test("abrir el menu «Ordenar» no mueve el diseno (el ancho de la barra de scroll ya esta reservado)", async () => {
    await conBarras(async (page) => {
      await page.goto("/play", { waitUntil: "networkidle" });
      const antes = await asideX(page);
      await page.getByRole("button", { name: /Ordenar/ }).first().click();
      await expect(page.getByRole("menuitem").first()).toBeVisible();
      expect(await asideX(page)).toBe(antes);
    });
  });

  test("el menu lateral esta en la misma posicion en Explorar, Mis entradas y Chats", async () => {
    await conBarras(async (page) => {
      const xs: number[] = [];
      for (const path of ["/play", "/play/mine", "/play/chats"]) {
        await page.goto(path, { waitUntil: "networkidle" });
        xs.push(await asideX(page));
      }
      expect(new Set(xs).size).toBe(1);
    });
  });
});

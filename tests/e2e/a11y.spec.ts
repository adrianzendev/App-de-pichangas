import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Accesibilidad (axe, WCAG 2.2 AA) de las pantallas del jugador. Requiere `npm run dev` y las cuentas de prueba @pichangas.test.
// Ejecutar: npx playwright test tests/e2e/a11y.spec.ts

const SERIOUS = ["serious", "critical"];

async function scan(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  return r.violations.filter((v) => SERIOUS.includes(v.impact ?? ""));
}
const summary = (v: Awaited<ReturnType<typeof scan>>) => v.map((x) => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => localStorage.setItem("analytics-consent", "denied"));
});

test("login sin violaciones serias", async ({ page }) => {
  await page.goto("/login", { waitUntil: "networkidle" });
  expect(summary(await scan(page))).toEqual([]);
});

test("banner de consentimiento sin violaciones serias", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto("/login", { waitUntil: "networkidle" });
  await expect(page.getByTestId("consent-banner")).toBeVisible();
  expect(summary(await scan(page))).toEqual([]);
  await ctx.close();
});

test("feed /play (con filtros abiertos) sin violaciones serias", async ({ page, context }) => {
  await context.request.post("/api/auth/dev-login", { data: { email: "luis@pichangas.test" } });
  await page.goto("/play", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Filtros/ }).click();
  expect(summary(await scan(page))).toEqual([]);
});

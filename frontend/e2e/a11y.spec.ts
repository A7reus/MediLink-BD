import path from "node:path";
import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// U8 — automated accessibility audit (axe-core, WCAG 2.0/2.1 A + AA) of every primary route on
// desktop and mobile Chromium. Serious and critical violations fail the test. OSM tiles are mocked.
//
// Documented exclusions (see docs/UX_UPGRADE_CHECKLIST.md › Final audit):
// - `.leaflet-tile-pane` / `.leaflet-shadow-pane`: third-party decorative raster tiles (`alt=""`,
//   `role="presentation"`) whose colours axe cannot evaluate. Pins, clusters, controls and labels
//   are our own buttons and stay in scope.
// - `label-content-name-mismatch` on two controls whose visible text is a code, not a label: the
//   language switch ("EN / বাং", named "Language: English. Switch to Bangla") and the desktop
//   avatar link (initials, named "Profile"). Their names describe the action in words; voice users
//   can say "Profile" / "Language". Every other control's name contains its visible text.
const KNOWN: Array<{ rule: string; html: RegExp }> = [
  { rule: "label-content-name-mismatch", html: /aria-label="(Language|ভাষা):/ },
  {
    rule: "label-content-name-mismatch",
    html: /aria-label="(Profile|প্রোফাইল)"[^>]*href="\/patient\/profile\/"|href="\/patient\/profile\/"[^>]*aria-label/,
  },
];

const STORE = "medilink-bd-demo";
const TILE = fs.readFileSync(path.join(__dirname, "fixtures", "tile.png"));

const ROUTES: Array<[string, string]> = [
  ["patient home", "/patient/"],
  ["medicine search", "/patient/medicines/"],
  ["results list", "/patient/results/?variant=paracetamol-500&qty=20&radius=20"],
  ["results map", "/patient/results/?variant=paracetamol-500&qty=20&radius=20&view=map"],
  ["pharmacy details", "/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20"],
  ["checkout", "/patient/checkout/"],
  ["orders", "/patient/orders/"],
  ["blood request", "/patient/blood/request/"],
  ["blood match", "/patient/blood/match/?id=REQ-2409"],
  ["donor", "/patient/donor/"],
  ["profile", "/patient/profile/"],
  ["pharmacy dashboard", "/pharmacy/"],
  ["POS", "/pharmacy/pos/"],
  ["pharmacy inventory", "/pharmacy/inventory/"],
  ["pharmacy orders", "/pharmacy/orders/"],
  ["procurement", "/pharmacy/procurement/"],
  ["analytics", "/pharmacy/analytics/"],
  ["institution dashboard", "/institution/"],
  ["institution inventory", "/institution/inventory/"],
  ["institution requests", "/institution/requests/"],
];

async function audit(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude(".leaflet-tile-pane")
    .exclude(".leaflet-shadow-pane")
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      ...v,
      nodes: v.nodes.filter((n) => !KNOWN.some((k) => k.rule === v.id && k.html.test(n.html))),
    }))
    .filter((v) => v.nodes.length > 0)
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

test.describe("U8 accessibility (axe, WCAG 2 A/AA)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: TILE }),
    );
  });

  for (const [name, url] of ROUTES) {
    test(`${name} has no serious or critical violations`, async ({ page }) => {
      await page.goto(url);
      await expect(page.locator("main").first()).toBeVisible();
      if (await page.locator("[data-geo-map]").count()) {
        await expect(page.locator('[data-map-ready="true"]').first()).toBeAttached();
      }
      expect(await audit(page)).toEqual([]);
    });
  }

  test("Bangla patient home and POS have no serious or critical violations", async ({ page }) => {
    await page.goto("/patient/");
    await page.evaluate((key) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      env.state.profile.locale = "bn";
      localStorage.setItem(key, JSON.stringify(env));
    }, STORE);
    for (const url of ["/patient/", "/pharmacy/pos/"]) {
      await page.goto(url);
      await expect(page.locator("html")).toHaveAttribute("lang", "bn");
      await expect(page.locator("main").first()).toBeVisible();
      expect(await audit(page)).toEqual([]);
    }
  });

  test("results map is keyboard operable: pins, clusters and controls", async ({ page }) => {
    await page.goto("/patient/results/?variant=paracetamol-500&qty=20&radius=20&view=map");
    const map = page.getByTestId("results-map").filter({ visible: true });
    await expect(map.locator('[data-map-ready="true"]')).toBeAttached();
    const first = map.locator("[data-geo-marker]").first();
    const id = await first.getAttribute("data-geo-marker");
    await first.focus();
    await expect(first).toBeFocused();
    await page.keyboard.press("Enter");
    // Selecting re-renders the pin outside the cluster index; find it again by id.
    await expect(map.locator(`[data-geo-marker="${id}"]`)).toHaveAttribute("aria-pressed", "true");
    const cluster = map.locator("[data-geo-cluster]").first();
    if (await cluster.count()) {
      await cluster.focus();
      await expect(cluster).toBeFocused();
    }
    const zoomIn = map.getByRole("button", { name: "Zoom in", exact: true }).first();
    await zoomIn.focus();
    await expect(zoomIn).toBeFocused();
    // Focus is visible (outline or ring) on map controls.
    const ring = await zoomIn.evaluate((el) => {
      const cs = getComputedStyle(el);
      return cs.outlineStyle !== "none" || cs.boxShadow !== "none";
    });
    expect(ring).toBe(true);
  });
});

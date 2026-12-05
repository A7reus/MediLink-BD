import path from "node:path";
import fs from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

// U2 — live OSM map engine on the dev showcase (/dev/components/#live-map).
// Every OSM tile request is answered with a tiny local PNG: CI never hits real tile servers.
// (A real-tile smoke check is done once, manually, outside the suite.)

const TILE = fs.readFileSync(path.join(__dirname, "fixtures", "tile.png"));
const TILES = "https://tile.openstreetmap.org/**";
const okTile = (route: Route) => route.fulfill({ status: 200, contentType: "image/png", body: TILE });

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("Failed to load resource")) errors.push(m.text());
  });
  return errors;
}

async function openMap(page: Page) {
  await page.goto("/dev/components/#live-map");
  const map = page.getByRole("region", { name: "Live map demo" });
  await map.scrollIntoViewIfNeeded();
  await expect(map.locator('[data-map-ready="true"]')).toBeAttached();
  return map;
}

const zoom = (page: Page) => page.getByTestId("map-zoom");

test.describe("U2 live map engine", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(TILES, okTile);
  });

  test("renders real Leaflet tiles, pins, ring, zone and a linked attribution", async ({ page }) => {
    const errors = watchErrors(page);
    const tileRequests: string[] = [];
    page.on("request", (r) => {
      if (r.url().startsWith("https://tile.openstreetmap.org/")) tileRequests.push(r.url());
    });
    const map = await openMap(page);
    await expect(map.locator('[data-tiles="ok"]')).toBeAttached();
    expect(await map.locator("img.leaflet-tile-loaded").count()).toBeGreaterThan(0);
    expect(tileRequests.every((u) => /\/1[0-9]\/\d+\/\d+\.png$/.test(u))).toBe(true);
    // A bounded number of tiles for one view — no prefetching of large areas.
    expect(tileRequests.length).toBeLessThan(40);

    await expect(map.getByRole("button", { name: /Savar Bazar Pharmacy \(demo\)/ })).toBeVisible();
    await expect(map.getByRole("button", { name: /Savar Community Hospital/ })).toBeVisible();
    await expect(map.getByRole("img", { name: "Radius 2 km" })).toBeAttached();
    await expect(map.getByRole("img", { name: "Approximate area: 6 donors (approx.)" })).toBeAttached();
    await expect(
      map.getByRole("img", { name: /Demo location near Jahangirnagar University/ }),
    ).toBeAttached();
    await expect(map.getByText("Demo location · near JU, Savar")).toBeVisible();

    const credit = map.getByRole("link", { name: "© OpenStreetMap contributors" });
    await expect(credit).toBeVisible();
    await expect(credit).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    await credit.click({ trial: true }); // not covered by pins or overlays
    expect(errors).toEqual([]);
  });

  test("zoom buttons change the zoom and count as user moves", async ({ page }) => {
    const map = await openMap(page);
    await expect(zoom(page)).toHaveText("13");
    await map.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect(zoom(page)).toHaveText("14");
    await expect(page.getByTestId("map-move-source")).toHaveText("user");
    await map.getByRole("button", { name: "Zoom out", exact: true }).click();
    await map.getByRole("button", { name: "Zoom out", exact: true }).click();
    await expect(zoom(page)).toHaveText("12");
  });

  test("dragging pans the map and reveals “Search this area”", async ({ page }) => {
    const map = await openMap(page);
    await expect(map.getByRole("button", { name: "Search this area" })).toHaveCount(0);
    const before = await page.getByTestId("map-center").textContent();
    const box = (await map.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height * 0.75;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 60, y - 20, { steps: 4 });
    await page.mouse.move(x - 140, y - 40, { steps: 4 });
    await page.mouse.up();
    await expect(page.getByTestId("map-center")).not.toHaveText(before ?? "");
    await expect(page.getByTestId("map-move-source")).toHaveText("user");
    const pill = map.getByRole("button", { name: "Search this area" });
    await expect(pill).toBeVisible();
    await pill.click();
    await expect(page.getByTestId("map-searches")).toHaveText("1");
    await expect(pill).toHaveCount(0);

    // Programmatic camera moves (fit) are reported as such and don't re-show the pill.
    await map.getByRole("button", { name: "Fit all results" }).click();
    await expect(page.getByTestId("map-move-source")).toHaveText("programmatic");
    await expect(pill).toHaveCount(0);
  });

  test("clicking a cluster zooms in and expands it into pins", async ({ page }) => {
    const map = await openMap(page);
    const cluster = map.getByRole("button", { name: "3 places here. Zoom in to see them" });
    await expect(cluster).toBeVisible();
    await expect(map.locator('[data-geo-marker="ph-ju-gate"]')).toHaveCount(0);
    await cluster.click();
    await expect(cluster).toHaveCount(0);
    for (const id of ["ph-ju-gate", "ph-prantik", "ph-campus"]) {
      await expect(map.locator(`[data-geo-marker="${id}"]`)).toBeVisible();
    }
    expect(Number(await zoom(page).textContent())).toBeGreaterThan(13);
  });

  test("pins are keyboard-selectable with Enter and Space", async ({ page }) => {
    const map = await openMap(page);
    const bazar = map.getByRole("button", { name: /Savar Bazar Pharmacy \(demo\)/ });
    await bazar.focus();
    await expect(bazar).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("map-selected")).toHaveText(/Savar Bazar Pharmacy/);
    // Selected variant: ink tag with the name.
    const selected = map.locator('[data-geo-marker="ph-savar-bazar"]');
    await expect(selected).toHaveAttribute("aria-pressed", "true");
    await expect(selected).toContainText("Savar Bazar · 60");

    const hospital = map.getByRole("button", { name: /Savar Community Hospital/ });
    await hospital.focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("map-selected")).toHaveText(/Savar Community Hospital/);
    await expect(selected).toHaveAttribute("aria-pressed", "false");
  });

  test("tile failures show a non-blocking banner and Retry reloads tiles", async ({ page }) => {
    await page.unroute(TILES);
    await page.route(TILES, (route) => route.fulfill({ status: 503, body: "" }));
    const map = await openMap(page);
    const banner = map.getByRole("alert").filter({ hasText: "Some map tiles didn’t load" });
    await expect(banner).toBeVisible();
    // Non-blocking: controls and pins still work.
    await map.getByRole("button", { name: "Zoom in", exact: true }).click();
    await expect(zoom(page)).toHaveText("14");

    await page.unroute(TILES);
    await page.route(TILES, okTile);
    await banner.getByRole("button", { name: "Retry" }).click();
    await expect(banner).toHaveCount(0);
    await expect(map.locator('[data-tiles="ok"]')).toBeAttached();
  });

  test("denied location keeps the demo location with clear feedback", async ({ page, context }) => {
    await context.clearPermissions();
    const map = await openMap(page);
    await map.getByRole("button", { name: "Use my location" }).click();
    await expect(map.getByRole("status").filter({ hasText: "Location permission was denied" })).toBeVisible();
    await expect(map.getByText("Demo location · near JU, Savar")).toBeVisible();
    await expect(map.getByRole("button", { name: "Recenter on the demo location" })).toBeVisible();
  });

  test("a fix far outside Bangladesh keeps the demo location; one inside is used", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 51.5072, longitude: -0.1276 });
    const map = await openMap(page);
    await map.getByRole("button", { name: "Use my location" }).click();
    await expect(map.getByText("Your location is outside Bangladesh")).toBeVisible();
    await expect(map.getByText("Demo location · near JU, Savar")).toBeVisible();

    await context.setGeolocation({ latitude: 23.8583, longitude: 90.2667 });
    await map.getByRole("button", { name: "Use my location" }).click();
    await expect(map.getByText("Showing your approximate location.")).toBeVisible();
    await expect(map.getByText("Your location (approximate)", { exact: true })).toBeVisible();
    await expect(page.getByTestId("map-center")).toHaveText("23.8583, 90.2667");
  });

  test("offline switches to “Map unavailable — showing list”", async ({ page, context }) => {
    const map = await openMap(page);
    await expect(map).toHaveAttribute("data-geo-state", "live");
    await context.setOffline(true);
    await expect(map).toHaveAttribute("data-geo-state", "offline");
    await expect(map.getByText("Map unavailable — showing list")).toBeVisible();
    await expect(page.getByText("Map unavailable (offline) — showing list")).toBeVisible();
    await context.setOffline(false);
    await expect(map).toHaveAttribute("data-geo-state", "live");
    await expect(map.getByText("Map unavailable — showing list")).toHaveCount(0);
  });

  test("the static image appears only as a labelled fallback", async ({ page }) => {
    const map = await openMap(page);
    await expect(map.getByText("Static map image — not live")).toHaveCount(0);
    await page.getByRole("switch", { name: /Show unavailable state/ }).click();
    await expect(map.getByText("Static map image — not live")).toBeVisible();
    await expect(map.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  });
});

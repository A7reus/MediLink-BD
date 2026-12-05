import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// F05 — U03 results (20:436 / 20:607 / 20:609 / 21:553 / 33:2141 / 34:3362 / 34:3546) and U04
// pharmacy details (28:3038 / 28:3205 / 28:3534). Runs on chromium-desktop (1440, web split
// view) and chromium-mobile (390, list ⇄ map).

const STORE = "medilink-bd-demo";
const PARA = "variant=paracetamol-500&qty=20";
const R20 = `/patient/results/?${PARA}&radius=20`;
const R5 = `/patient/results/?${PARA}&radius=5`;

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;
const card = (page: Page, id: string) => page.getByTestId(`card-${id}`);
const pin = (page: Page, id: string) => page.locator(`[data-geo-marker="${id}"]`);

// Live map: every OSM tile request is answered with a tiny local PNG (never real tiles in CI).
const TILE = fs.readFileSync(path.join(__dirname, "fixtures", "tile.png"));
test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: TILE }),
  );
});

async function mapReady(page: Page) {
  await expect(page.getByTestId("results-map").locator('[data-map-ready="true"]')).toBeAttached();
}

/** Results on the map: loose pins + the members of every cluster. */
async function mapResultCount(page: Page) {
  const map = page.getByTestId("results-map");
  const pins = await map.locator("[data-geo-marker]").count();
  const clusters = await map
    .locator("[data-geo-cluster]")
    .evaluateAll((els) => els.reduce((n, e) => n + Number(e.getAttribute("data-geo-cluster")), 0));
  return pins + clusters;
}

async function noHorizontalOverflow(page: Page) {
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(sw).toBeLessThanOrEqual(w);
}

test.describe("U03 results", () => {
  test("20 km: expanded radius, live levels and U04 links (20:436 / 21:553)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(R20);
    const screen = page.getByTestId("screen-patient-results");
    await expect(screen.getByTestId("results-count")).toHaveText("10 pharmacies within 20 km");
    await expect(screen.getByText("Radius expanded from 5 km to 20 km")).toBeVisible();
    await expect(card(page, "ph-riverside")).toContainText("40 tablets available");
    await expect(card(page, "ph-riverside")).toContainText("Courier ৳60");
    await expect(card(page, "ph-riverside")).toContainText("Updated 5 min ago (demo)");
    await expect(card(page, "ph-greenfield")).toContainText("Only 8 of 20 tablets");
    await expect(card(page, "ph-central")).toContainText("Out of stock · last synced 26 h ago");
    await expect(card(page, "ph-central")).toContainText("Data may be outdated");
    await expect(page.getByRole("button", { name: "Full quantity" })).toHaveAttribute("aria-pressed", "true");

    if (isMobile(page)) {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Results");
      await expect(page.getByTestId("results-map")).toHaveCount(0);
    } else {
      await expect(page.getByTestId("query-summary")).toContainText("Paracetamol 500 mg · Tablet");
      await expect(page.getByTestId("map-legend")).toContainText("Availability for 20 tablets");
      await mapReady(page);
      // Selected (full) pin: dark tag with the name; partial / none differ by icon and shape.
      await expect(pin(page, "ph-riverside")).toHaveAttribute("aria-pressed", "true");
      await expect(pin(page, "ph-riverside")).toHaveText(/Riverside · 40/);
      await expect(pin(page, "ph-kalampur")).toHaveAccessibleName(/Kalampur Highway Pharmacy/);
      await expect.poll(() => mapResultCount(page)).toBe(10);
      await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toHaveAttribute(
        "href",
        "https://www.openstreetmap.org/copyright",
      );
    }

    await card(page, "ph-riverside").click();
    await expect(page).toHaveURL(/\/patient\/pharmacy\/\?id=ph-riverside&variant=paracetamol-500&qty=20$/);
    await expect(page.getByTestId("screen-patient-pharmacy")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("5 km: no full match offers the wider radius (20:607)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(R5);
    await expect(page.getByTestId("results-count")).toHaveText("5 pharmacies within 5 km");
    const banner = page.getByTestId("no-full-match");
    await expect(banner).toContainText("No pharmacy within 5 km has all 20 tablets");
    await expect(banner).toContainText("Greenfield has 8. Expand the radius or change the quantity.");
    await banner.getByRole("button", { name: "Search 20 km" }).click();
    await expect(page).toHaveURL(/radius=20/);
    await expect(page.getByTestId("results-count")).toHaveText("10 pharmacies within 20 km");
    await expect(page.getByText("Radius expanded from 5 km to 20 km")).toBeVisible();
    await page.goto(R5);
    await page.getByTestId("no-full-match").getByRole("button", { name: "Change qty" }).click();
    await expect(page).toHaveURL(
      /\/patient\/medicines\/\?q=Paracetamol\+500\+mg&variant=paracetamol-500&qty=20/,
    );
    expect(errors).toEqual([]);
  });

  test("filters, partial reservations and sort/radius sheet", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(R20);
    await expect(page.getByTestId("results-count")).toHaveText("10 pharmacies within 20 km");

    await page.getByRole("button", { name: "Delivery" }).click();
    await expect(page).toHaveURL(/filter=delivery/);
    await expect(page.getByTestId("results-count")).toHaveText("6 pharmacies within 20 km");
    await page.getByRole("button", { name: "Delivery" }).click();
    await expect(page.getByTestId("results-count")).toHaveText("10 pharmacies within 20 km");

    // Full quantity off: partial matches can be reserved for what they have.
    await page.getByRole("button", { name: "Full quantity" }).click();
    await expect(page).toHaveURL(/filter=partial/);
    await expect(card(page, "ph-greenfield")).toContainText("8 of 20 tablets — reserve 8 here");
    await expect(card(page, "ph-greenfield")).toHaveAttribute("href", /qty=8$/);

    await page.getByTestId("sort-chip").click();
    const sheet = page.getByRole("dialog", { name: "Sort & radius" });
    await sheet.getByText("Distance — nearest first").click();
    await expect(page).toHaveURL(/sort=distance/);
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("sort-chip")).toHaveText(/Sort: distance/);
    const ids = await page
      .getByTestId("results-list")
      .locator("[data-testid^=card-]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    expect(ids).toEqual([
      "card-ph-greenfield",
      "card-ph-campus",
      "card-ph-genda",
      "card-ph-central",
      "card-ph-nabinagar",
      "card-ph-zirabo",
      "card-ph-hemayetpur-square",
      "card-ph-aminbazar",
      "card-ph-riverside",
      "card-ph-kalampur",
    ]);

    // Radius from the same sheet.
    await page.getByTestId("sort-chip").click();
    const slider = page.getByRole("slider", { name: "Search radius" });
    await slider.focus();
    await slider.press("ArrowLeft");
    await expect(page).toHaveURL(/radius=10/);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("results-count")).toHaveText("7 pharmacies within 10 km");
    expect(errors).toEqual([]);
  });

  test("loading skeletons and the error / map-unavailable state with retry (34:3362 / 34:3546)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`${R20}&demo=loading`);
    await expect(page.getByTestId("results-loading")).toContainText(
      "Checking live stock at nearby pharmacies…",
    );
    await page.waitForTimeout(1200);
    await expect(page.getByTestId("results-loading")).toBeVisible();

    await page.goto(`${R20}&demo=error`);
    await expect(page.getByText("Couldn’t refresh stock")).toBeVisible();
    await expect(page.getByText("Showing results from 6 minutes ago.", { exact: false })).toBeVisible();
    await expect(page.getByTestId("map-unavailable")).toContainText("Map unavailable — use the list below");
    await expect(card(page, "ph-riverside")).toContainText("40 tablets (may have changed)");
    await expect(card(page, "ph-riverside")).toContainText("Last synced 6 min ago");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page).not.toHaveURL(/demo=error/);
    await expect(page.getByTestId("results-error")).toHaveCount(0);
    await expect(card(page, "ph-riverside")).toContainText("40 tablets available");
    expect(errors).toEqual([]);
  });

  test("going offline shows cached results until a retry succeeds", async ({ page, context }) => {
    await page.goto(R20);
    await expect(card(page, "ph-riverside")).toContainText("40 tablets available");
    await context.setOffline(true);
    await expect(page.getByText("Couldn’t refresh stock")).toBeVisible();
    await expect(card(page, "ph-riverside")).toContainText("(may have changed)");
    await context.setOffline(false);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByTestId("results-error")).toHaveCount(0);
    await expect(card(page, "ph-riverside")).toContainText("40 tablets available");
  });

  test("U01 “View on map” without a medicine reopens the last search, else prompts", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/results/?view=map");
    await expect(page).toHaveURL(/\/patient\/results\/\?variant=paracetamol-500&qty=20&radius=20&view=map$/);
    await expect(page.getByTestId("results-map")).toBeVisible();

    await page.evaluate((key) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      env.state.profile.recentSearches = [];
      localStorage.setItem(key, JSON.stringify(env));
    }, STORE);
    await page.goto("/patient/results/");
    await expect(page.getByText("Choose a medicine to see stock nearby")).toBeVisible();
    await page.getByRole("button", { name: "Find a medicine" }).click();
    await expect(page).toHaveURL(/\/patient\/medicines\/$/);
    expect(errors).toEqual([]);
  });

  test("live: a change in another tab recomputes counts, levels and age", async ({ page, context }) => {
    const errors = watchErrors(page);
    await page.goto(R20);
    await expect(card(page, "ph-riverside")).toContainText("40 tablets available");

    // A second tab (e.g. the pharmacy portal) sells 25 tablets at Riverside.
    const other = await context.newPage();
    await other.goto("/patient/profile/");
    await other.evaluate((key) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      let left = 25;
      for (const b of env.state.batches) {
        if (b.pharmacyId !== "ph-riverside" || b.variantId !== "paracetamol-500" || left <= 0) continue;
        const take = Math.min(left, b.onHand);
        b.onHand -= take;
        b.updatedAt = Date.now();
        left -= take;
      }
      localStorage.setItem(key, JSON.stringify(env));
    }, STORE);
    await other.close();

    await expect(card(page, "ph-riverside")).toContainText("Only 15 of 20 tablets");
    await expect(card(page, "ph-riverside")).toContainText("Updated just now (demo)");
    // Riverside drops to partial; the distant Kalampur courier option is now the only full match.
    await expect(page.getByTestId("results-count")).toHaveText("10 pharmacies within 20 km");
    await expect(card(page, "ph-kalampur")).toContainText("60 tablets available");
    await expect(page.getByText("No pharmacy within 20 km has all 20 tablets")).toHaveCount(0);
    await expect(page.getByTestId("results-live")).toContainText("Riverside Pharmacy 15 tablets");
    expect(errors).toEqual([]);
  });

  test("360 px stress layout has no horizontal overflow (33:2141)", async ({ page }) => {
    test.skip(!isMobile(page), "mobile only");
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(R20);
    await expect(card(page, "ph-central")).toBeVisible();
    await noHorizontalOverflow(page);
    await page.goto("/patient/pharmacy/?id=ph-greenfield&variant=paracetamol-500&qty=20");
    await expect(page.getByTestId("insufficient")).toBeVisible();
    await noHorizontalOverflow(page);
  });
});

test.describe("U03 live map", () => {
  test("mobile map: sheet snaps by button and keyboard; pin → preview without navigating", async ({
    page,
  }) => {
    test.skip(!isMobile(page), "mobile composition");
    const errors = watchErrors(page);
    await page.goto(R20);
    await page.getByRole("radio", { name: "Map" }).click();
    await expect(page).toHaveURL(/view=map/);
    await mapReady(page);
    const sheet = page.getByTestId("map-sheet");
    const handle = page.getByTestId("map-sheet-handle");
    await expect(sheet).toHaveAttribute("data-snap", "peek");
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(sheet).toContainText("10 pharmacies near Savar");

    await handle.click();
    await expect(sheet).toHaveAttribute("data-snap", "half");
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await handle.focus();
    await page.keyboard.press("Enter");
    await expect(sheet).toHaveAttribute("data-snap", "full");
    await page.keyboard.press("Space");
    await expect(sheet).toHaveAttribute("data-snap", "peek");

    // Pin → selected state, row + compact preview; the sheet rises; no navigation.
    await pin(page, "ph-kalampur").click();
    await expect(page).toHaveURL(/\/patient\/results\/.*selected=ph-kalampur/);
    await expect(pin(page, "ph-kalampur")).toHaveAttribute("aria-pressed", "true");
    await expect(sheet).toHaveAttribute("data-snap", "half");
    const preview = page.getByTestId("pin-preview");
    await expect(preview).toContainText("Kalampur Highway Pharmacy");
    await expect(preview).toContainText("Requested 20 tablets · 60 available");
    await expect(preview).toContainText("aerial");
    await expect(page.getByTestId("sheet-card-ph-kalampur")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();

    // Explicit CTA opens U04; browser back restores view, selection and sheet.
    await preview.getByRole("link", { name: "View pharmacy" }).click();
    await expect(page).toHaveURL(/\/patient\/pharmacy\/\?id=ph-kalampur&variant=paracetamol-500&qty=20$/);
    await page.goBack();
    await expect(page).toHaveURL(/view=map.*selected=ph-kalampur/);
    await mapReady(page);
    await expect(pin(page, "ph-kalampur")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("map-sheet")).toHaveAttribute("data-snap", "half");

    await page.getByRole("button", { name: "Clear selection" }).click();
    await expect(page).toHaveURL(/selected=none/);
    await page.getByRole("button", { name: "Back" }).first().click();
    await expect(page).not.toHaveURL(/view=map/);
    await expect(page.getByTestId("results-list")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("mobile map: drag the sheet handle with a real pointer", async ({ page }) => {
    test.skip(!isMobile(page), "mobile composition");
    await page.goto(`${R20}&view=map`);
    await mapReady(page);
    const handle = page.getByTestId("map-sheet-handle");
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y - 520, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByTestId("map-sheet")).toHaveAttribute("data-snap", "full");
  });

  test("web split view: row ⇄ pin sync, preview CTA and state on back (21:553)", async ({ page }) => {
    test.skip(isMobile(page), "web composition");
    const errors = watchErrors(page);
    await page.goto(R20);
    await mapReady(page);
    await card(page, "ph-kalampur").hover();
    await expect(page).toHaveURL(/selected=ph-kalampur/);
    await expect(pin(page, "ph-kalampur")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("pin-preview")).toContainText("Kalampur Highway Pharmacy");

    // Pin → its row is highlighted and scrolled into view inside the list; never navigates.
    await page.mouse.move(1000, 600);
    await pin(page, "ph-riverside").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/patient\/results\/.*selected=ph-riverside/);
    await expect(pin(page, "ph-riverside")).toHaveAttribute("aria-pressed", "true");
    await expect(card(page, "ph-riverside")).toBeInViewport();
    const preview = page.getByTestId("pin-preview");
    await expect(preview).toContainText("Requested 20 tablets · 40 available");
    await expect(preview).toContainText("Pickup · Courier ৳60");

    await preview.getByRole("link", { name: "Reserve" }).click();
    await expect(page).toHaveURL(/\/patient\/pharmacy\/\?id=ph-riverside&variant=paracetamol-500&qty=20$/);
    await page.goBack();
    await mapReady(page);
    await expect(pin(page, "ph-riverside")).toHaveAttribute("aria-pressed", "true");
    expect(errors).toEqual([]);
  });

  test("partial selection shows the shortfall; clusters expand on tap", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${R20}&view=map&selected=ph-greenfield`);
    await mapReady(page);
    if (isMobile(page)) await page.getByTestId("map-sheet-handle").click();
    await expect(page.getByTestId("pin-preview-shortfall")).toContainText("Short by 12");
    await expect(page.getByTestId("pin-preview").getByRole("link", { name: "Reserve" })).toHaveCount(0);

    const cluster = page.getByTestId("results-map").locator("[data-geo-cluster]").first();
    await expect(cluster).toBeVisible();
    const ids = () =>
      page
        .getByTestId("results-map")
        .locator("[data-geo-marker]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-geo-marker")));
    const before = await ids();
    await cluster.click();
    // The cluster's members appear as their own pins.
    await expect.poll(async () => (await ids()).some((id) => !before.includes(id))).toBe(true);
    expect(errors).toEqual([]);
  });

  test("filters update list and map together; search this area only after a pan", async ({ page }) => {
    test.skip(isMobile(page), "web composition (the sheet covers the drag area on mobile)");
    const errors = watchErrors(page);
    await page.goto(R20);
    await mapReady(page);
    await expect.poll(() => mapResultCount(page)).toBe(10);
    await page.getByRole("button", { name: "Delivery" }).click();
    await expect(page.getByTestId("results-count")).toHaveText("6 pharmacies within 20 km");
    await expect.poll(() => mapResultCount(page)).toBe(6);
    await page.getByRole("button", { name: "Delivery" }).click();
    await expect.poll(() => mapResultCount(page)).toBe(10);

    const searchHere = page.getByRole("button", { name: "Search this area" });
    await expect(searchHere).toHaveCount(0);
    const region = page.getByRole("region", { name: "Map of pharmacies near Savar" });
    const box = (await region.boundingBox())!;
    await page.mouse.move(box.x + box.width - 200, box.y + box.height - 150);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 420, box.y + box.height - 260, { steps: 8 });
    await page.mouse.up();
    await expect(searchHere).toBeVisible();
    await searchHere.click();
    await expect(page.getByTestId("results-count")).toHaveText(/in this map area/);
    await expect(page.getByTestId("area-banner")).toBeVisible();
    await page.getByRole("button", { name: "Back to within 20 km" }).click();
    await expect(page.getByTestId("results-count")).toHaveText("10 pharmacies within 20 km");
    expect(errors).toEqual([]);
  });

  test("offline: the map gives way to a list-only view that still works", async ({ page, context }) => {
    await page.goto(`${R20}&view=map`);
    await mapReady(page);
    await context.setOffline(true);
    await expect(page.getByText("Couldn’t refresh stock")).toBeVisible();
    await expect(card(page, "ph-riverside")).toContainText("(may have changed)");
    if (isMobile(page)) await expect(page.getByTestId("results-map")).toHaveCount(0);
    else await expect(page.getByTestId("map-unavailable")).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe("U04 pharmacy details", () => {
  test("live mini-map: pharmacy + You, aerial distance and open-in-map", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20");
    const snippet = page.getByTestId("map-snippet").first();
    await snippet.scrollIntoViewIfNeeded();
    await expect(snippet.locator('[data-map-ready="true"]')).toBeAttached();
    await expect(snippet.locator('[data-geo-marker="ph-riverside"]')).toBeAttached();
    await expect(snippet.getByTestId("map-snippet-distance")).toHaveText("≈ 12 km aerial");
    // The shield keeps page scroll until the map is tapped.
    await snippet.getByTestId("map-snippet-activate").click();
    await expect(snippet.getByTestId("map-snippet-activate")).toHaveCount(0);
    await snippet.getByRole("link", { name: "Open in map" }).click();
    await expect(page).toHaveURL(
      /\/patient\/results\/\?variant=paracetamol-500&qty=20&radius=20&view=map&selected=ph-riverside$/,
    );
    await mapReady(page);
    await expect(pin(page, "ph-riverside")).toHaveAttribute("aria-pressed", "true");
    expect(errors).toEqual([]);
  });

  test("Riverside: quantity, fulfilment and the checkout contract (28:3038 / 28:3534)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20");
    const screen = page.getByTestId("screen-patient-pharmacy");
    await expect(screen.getByText("Riverside Pharmacy", { exact: true }).first()).toBeVisible();
    await expect(screen.getByText("Open · closes 10:00 pm")).toBeVisible();
    await expect(page.getByTestId("stock-banner")).toContainText("40 tablets available");
    await expect(page.getByRole("radio", { name: /Courier/ })).toBeChecked();
    const cta = page.getByTestId("reserve-continue");
    await expect(cta).toHaveAttribute(
      "href",
      "/patient/checkout/?pharmacy=ph-riverside&variant=paracetamol-500&qty=20&fulfilment=courier",
    );
    if (isMobile(page)) {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pharmacy");
      await expect(page.getByTestId("sticky-action")).toContainText("20 × ৳2 = ৳40 · courier ৳60");
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
    } else {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Riverside Pharmacy");
      await expect(page.getByTestId("order-summary")).toContainText("Total৳100");
      await expect(page.getByTestId("row-paracetamol-500")).toContainText("Selected");
    }

    await page.getByRole("button", { name: "Increase quantity" }).click();
    await expect(page).toHaveURL(/qty=21/);
    await page.getByRole("radio", { name: /Pickup/ }).click();
    await expect(page.getByRole("radio", { name: /Pickup/ })).toBeChecked();
    await expect(page).toHaveURL(/fulfilment=pickup/);
    await expect(cta).toHaveAttribute(
      "href",
      "/patient/checkout/?pharmacy=ph-riverside&variant=paracetamol-500&qty=21&fulfilment=pickup",
    );
    // Whole numbers only, never above what is available.
    const input = page.getByRole("spinbutton", { name: /Quantity of Paracetamol 500 mg/ });
    await input.fill("41");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await input.fill("40");
    await expect(page).toHaveURL(/qty=40/);
    await expect(page.getByRole("button", { name: "Increase quantity" })).toBeDisabled();

    await cta.click();
    await expect(page).toHaveURL(
      /\/patient\/checkout\/\?pharmacy=ph-riverside&variant=paracetamol-500&qty=40&fulfilment=pickup$/,
    );
    expect(errors).toEqual([]);
  });

  test("Greenfield: insufficient stock blocks continue and offers alternatives (28:3205)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/pharmacy/?id=ph-greenfield&variant=paracetamol-500&qty=20");
    await expect(page.getByTestId("stock-banner")).toContainText("Only 8 of 20 tablets");
    await expect(
      page.getByText("Greenfield can’t fill 20 tablets. Reduce to 8 or choose a pharmacy with full stock."),
    ).toBeVisible();
    const cta = page.getByTestId("reserve-continue");
    await expect(cta).toBeDisabled();
    if (isMobile(page)) {
      await expect(cta).toHaveText(/Reserve unavailable/);
      await expect(page.getByTestId("sticky-action")).toContainText("Not enough stock for 20 tablets");
    }
    await expect(page.getByRole("link", { name: "See full matches" })).toHaveAttribute(
      "href",
      `/patient/results/?${PARA}&radius=20`,
    );
    await page.getByRole("button", { name: "Use 8 tablets" }).click();
    await expect(page).toHaveURL(/qty=8/);
    await expect(page.getByTestId("insufficient")).toHaveCount(0);
    // Greenfield has no courier: pickup only.
    await expect(page.getByRole("radio", { name: /Courier/ })).toBeDisabled();
    await expect(page.getByTestId("reserve-continue")).toHaveAttribute(
      "href",
      "/patient/checkout/?pharmacy=ph-greenfield&variant=paracetamol-500&qty=8&fulfilment=pickup",
    );
    expect(errors).toEqual([]);
  });

  test("cold-chain items are pickup only; other products switch the request", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/pharmacy/?id=ph-riverside&variant=insulin-glargine&qty=2");
    await expect(page.getByRole("radio", { name: /Courier/ })).toBeDisabled();
    await expect(page.getByText("Cold-chain item · pickup only")).toBeVisible();
    await expect(page.getByTestId("reserve-continue")).toHaveAttribute("href", /fulfilment=pickup$/);
    if (!isMobile(page)) {
      await page
        .getByTestId("row-ors-sachet")
        .getByRole("button", { name: "Add ORS sachet to your request" })
        .click();
      await expect(page).toHaveURL(/variant=ors-sachet&qty=1/);
      await expect(page.getByTestId("row-ors-sachet")).toContainText("Selected");
    } else {
      await expect(page.getByTestId("also-in-stock")).toContainText("Paracetamol 500 mg · Tablet");
    }
    expect(errors).toEqual([]);
  });

  test("mock contact, directions and hours sheets", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20");
    await page.getByRole("button", { name: isMobile(page) ? "Directions" : "Directions (mock)" }).click();
    const dir = page.getByRole("dialog", { name: "Directions (demo)" });
    await expect(dir).toContainText("Straight-line view from Savar to Riverside Pharmacy (12 km)");
    await expect(dir.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
    await dir.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: isMobile(page) ? "Call" : "Call (mock)" }).click();
    const call = page.getByRole("dialog", { name: "Contact (demo)" });
    await expect(call.getByRole("button", { name: "Call — disabled in demo" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(call).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("an unknown pharmacy shows the not-found state", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/pharmacy/?id=ph-nowhere");
    await expect(page.getByText("Pharmacy not found")).toBeVisible();
    await page.getByRole("link", { name: "Back to results" }).click();
    // U03 without a medicine reopens the last search.
    await expect(page).toHaveURL(/\/patient\/results\/\?variant=paracetamol-500/);
    expect(errors).toEqual([]);
  });
});

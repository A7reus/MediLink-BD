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
const mapView = (page: Page) =>
  page.getByRole("region", { name: "Map of pharmacies near Savar" }).getAttribute("data-view");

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
      for (const id of ["ph-riverside", "ph-greenfield", "ph-central"])
        await expect(page.getByTestId(`pin-${id}`)).toBeVisible();
      await expect(page.getByTestId("pin-ph-riverside")).toHaveAttribute("aria-pressed", "true");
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

test.describe("U03 map", () => {
  test("mobile map: selected sheet, edge cluster, keyboard pins and bounded pan (20:609)", async ({
    page,
  }) => {
    test.skip(!isMobile(page), "mobile composition");
    const errors = watchErrors(page);
    await page.goto(R20);
    await page.getByRole("radio", { name: "Map" }).click();
    await expect(page).toHaveURL(/view=map/);
    await expect(page.getByTestId("sheet-card-ph-riverside")).toContainText("40 tablets available");
    await expect(page.getByTestId("pin-ph-riverside")).toHaveText(/Riverside · 40/);

    const cluster = page.getByTestId("map-edge-cluster");
    // Every off-screen result around the patient is summarised (Kalampur 60, Greenfield 8, …).
    await expect(cluster).toHaveText(/9 near you · 60 · 8 · /);
    await cluster.click();
    const green = page.getByTestId("pin-ph-greenfield");
    await expect(green).toBeInViewport();
    await green.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/selected=ph-greenfield/);
    await expect(page.getByTestId("sheet-card-ph-greenfield")).toContainText("Only 8 of 20 tablets");

    // Keyboard pan and zoom on the map region; the view stays inside the image.
    const region = page.getByRole("region", { name: "Map of pharmacies near Savar" });
    const before = await mapView(page);
    await region.focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => mapView(page)).not.toBe(before);
    for (let i = 0; i < 60; i++) await page.keyboard.press("ArrowRight");
    const [scale, x] = (await mapView(page))!.split(",").map(Number);
    expect(x).toBeGreaterThanOrEqual(390 - 1536 * scale - 1);
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(async () => Number((await mapView(page))!.split(",")[0])).toBeGreaterThan(scale);

    await page.getByRole("button", { name: "Clear selection" }).click();
    await expect(page).toHaveURL(/selected=none/);
    await expect(page.getByTestId("map-sheet")).toContainText("10 pharmacies near Savar");
    await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();

    await page.getByRole("button", { name: "Back" }).first().click();
    await expect(page).not.toHaveURL(/view=map/);
    await expect(page.getByTestId("results-list")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("web split view: card ⇄ pin sync and opening a pharmacy from its pin (21:553)", async ({ page }) => {
    test.skip(isMobile(page), "web composition");
    const errors = watchErrors(page);
    await page.goto(R20);
    await card(page, "ph-greenfield").hover();
    await expect(page).toHaveURL(/selected=ph-greenfield/);
    await expect(page.getByTestId("pin-ph-greenfield")).toHaveAttribute("aria-pressed", "true");

    const central = page.getByTestId("pin-ph-central");
    await central.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/selected=ph-central/);
    await expect(central).toHaveAttribute("aria-pressed", "true");
    await expect(card(page, "ph-central")).toBeInViewport();

    const before = await mapView(page);
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => mapView(page)).not.toBe(before);
    // Drag pans the map.
    const region = page.getByRole("region", { name: "Map of pharmacies near Savar" });
    const box = (await region.boundingBox())!;
    const v1 = await mapView(page);
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + 250, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => mapView(page)).not.toBe(v1);

    await page.getByTestId("pin-ph-central").click();
    await expect(page).toHaveURL(/\/patient\/pharmacy\/\?id=ph-central&variant=paracetamol-500&qty=20$/);
    await expect(page.getByTestId("stock-banner")).toContainText("Out of stock");
    expect(errors).toEqual([]);
  });
});

test.describe("U04 pharmacy details", () => {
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

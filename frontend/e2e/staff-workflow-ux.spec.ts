import { expect, test, type Page } from "@playwright/test";

// U7 staff workflow UX: POS keyboard + scan, double-complete guard, inventory live values,
// order queue transitions reaching the patient, analytics tooltip keyboard access.

const STORE = "medilink-bd-demo";
const ORDER = "ML-ORD-1042";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

test.beforeEach(({}, info) =>
  test.skip(info.project.name !== "chromium-desktop", "staff desktop flows (1440 / 1024 frames)"),
);

async function edit(page: Page, fn: string) {
  await page.evaluate(
    ([key, body]) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      new Function("s", body)(env.state);
      localStorage.setItem(key, JSON.stringify(env));
    },
    [STORE, fn] as const,
  );
}

const sales = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state.sales.length as number, STORE);

test.describe("POS", () => {
  test("keyboard flow: / focuses search, arrows pick, Enter adds, +/− change qty, Ctrl+Enter completes", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/pos/");
    const pos = page.getByTestId("screen-pharmacy-pos");
    await expect(pos.getByText("Cart is empty")).toBeVisible();
    const search = pos.getByTestId("pos-search");

    await page.locator("body").click();
    await page.keyboard.press("/");
    await expect(search).toBeFocused();
    await page.keyboard.type("a");
    await expect(pos.getByText(/matches · ↑\/↓ to pick, Enter to add/)).toBeVisible();
    const first = pos.locator("tr[data-picked]");
    await expect(first).toHaveCount(1);
    const firstId = await first.getAttribute("data-testid");
    await page.keyboard.press("ArrowDown");
    const secondId = await pos.locator("tr[data-picked]").getAttribute("data-testid");
    expect(secondId).not.toBe(firstId);
    await page.keyboard.press("Enter");
    const vid = secondId!.replace("pos-row-", "");
    await expect(pos.getByTestId(`pos-qty-${vid}`)).toHaveValue("1");
    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();

    // Quantity from the keyboard on the focused cart line.
    await pos.getByTestId(`pos-qty-${vid}`).focus();
    await page.keyboard.press("+");
    await page.keyboard.press("ArrowUp");
    await expect(pos.getByTestId(`pos-qty-${vid}`)).toHaveValue("3");
    await page.keyboard.press("-");
    await expect(pos.getByTestId(`pos-qty-${vid}`)).toHaveValue("2");

    // F2 also focuses search; footer lists the shortcuts.
    await page.keyboard.press("F2");
    await expect(search).toBeFocused();
    await expect(pos.locator("footer")).toContainText("Ctrl+Enter");

    const before = await sales(page);
    await page.keyboard.press("Control+Enter");
    const receipt = page.getByTestId("pos-receipt");
    await expect(receipt).toBeVisible();
    await expect(receipt).toHaveAttribute("data-motion", "dialog");
    expect(await sales(page)).toBe(before + 1);
    await receipt.getByRole("button", { name: "New sale" }).click();
    await expect(pos.getByText("Cart is empty")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("scan simulation: a seeded batch adds its medicine; expired batch fails inline", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/pos/");
    const pos = page.getByTestId("screen-pharmacy-pos");
    const search = pos.getByTestId("pos-search");
    await expect(pos.getByText("Cart is empty")).toBeVisible();

    await search.fill("B-2411");
    await search.press("Enter");
    await expect(pos.getByTestId("pos-qty-paracetamol-500")).toHaveValue("1");
    await search.fill("b-2411");
    await search.press("Enter");
    await expect(pos.getByTestId("pos-qty-paracetamol-500")).toHaveValue("2");

    await search.fill("B-CTZ18");
    await search.press("Enter");
    await expect(pos.getByTestId("pos-scan-error")).toContainText("B-CTZ18");
    await expect(pos.getByTestId("pos-scan-error")).toContainText("expired");
    await expect(pos.getByTestId("pos-qty-cetirizine-10")).toHaveCount(0);
    await expect(search).toHaveValue("B-CTZ18");
    // Typing clears the inline error.
    await search.fill("");
    await expect(pos.getByTestId("pos-scan-error")).toHaveCount(0);

    // The Demo scan button scans the FEFO batch of the demo medicine.
    await pos.getByRole("button", { name: "Demo scan" }).first().click();
    await expect(pos.getByTestId("pos-qty-paracetamol-500")).toHaveValue("3");
    expect(errors).toEqual([]);
  });

  test("double completion is blocked: F9 + Ctrl+Enter + click records one sale", async ({ page }) => {
    await page.goto("/pharmacy/pos/");
    const pos = page.getByTestId("screen-pharmacy-pos");
    await expect(pos.getByText("Cart is empty")).toBeVisible();
    await pos.getByTestId("pos-search").fill("B-2411");
    await pos.getByTestId("pos-search").press("Enter");
    await expect(pos.getByTestId("pos-qty-paracetamol-500")).toHaveValue("1");
    const before = await sales(page);
    await page.evaluate(() => {
      const fire = (init: KeyboardEventInit) =>
        window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
      fire({ key: "F9" });
      fire({ key: "Enter", ctrlKey: true });
      (document.querySelector('[data-testid="pos-complete"]') as HTMLButtonElement | null)?.click();
      fire({ key: "F9" });
    });
    await expect(page.getByTestId("pos-receipt")).toBeVisible();
    expect(await sales(page)).toBe(before + 1);
  });

  test("adding 20 items quickly keeps every line and a stable total", async ({ page }) => {
    await page.goto("/pharmacy/pos/");
    const pos = page.getByTestId("screen-pharmacy-pos");
    await expect(pos.getByText("Cart is empty")).toBeVisible();
    const add = pos.getByRole("button", { name: /^Add / }).and(pos.locator(":not([disabled])"));
    const n = Math.min(20, await add.count());
    for (let i = 0; i < n; i++) await add.nth(i).click();
    await expect(pos.getByTestId("pos-cart").locator("li")).toHaveCount(n);
    await expect(pos.getByTestId("pos-total")).not.toHaveText("৳0");
  });
});

test.describe("Inventory", () => {
  test("stock values update after a POS sale (live, other tab)", async ({ page }) => {
    await page.goto("/pharmacy/inventory/");
    const row = page.getByTestId("inv-row-B-2411");
    await expect(row.getByTestId("cell-onhand")).toHaveText("40");
    const pos = await page.context().newPage();
    await pos.goto("/pharmacy/pos/");
    const screen = pos.getByTestId("screen-pharmacy-pos");
    await expect(screen.getByText("Cart is empty")).toBeVisible();
    await screen.getByTestId("pos-search").fill("B-2411");
    await screen.getByTestId("pos-search").press("Enter");
    await screen.getByTestId("pos-qty-paracetamol-500").fill("5");
    await screen.getByTestId("pos-complete").click();
    await expect(pos.getByTestId("pos-receipt")).toBeVisible();
    await pos.close();
    await expect(row.getByTestId("cell-onhand")).toHaveText("35");
  });

  test("active filter is visible and the adjusted row stays marked after the drawer closes", async ({
    page,
  }) => {
    await page.goto("/pharmacy/inventory/");
    await expect(page.getByTestId("inv-row-B-2411")).toBeVisible();
    await page.getByLabel("Category").selectOption({ index: 1 });
    await expect(page.locator("[data-active]")).toHaveCount(1);
    await page.getByLabel("Category").selectOption("all");
    await expect(page.locator("[data-active]")).toHaveCount(0);

    const row = page.getByTestId("inv-row-B-2411");
    await row.getByRole("button").click();
    await page.keyboard.press("Escape");
    await expect(row).toHaveAttribute("data-selected", "true");
  });
});

test.describe("Online orders", () => {
  test("accept and dispatch move the order between queues and reach the patient's tracking", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/orders/");
    await expect(page.getByRole("tab", { name: /Open/ })).toBeVisible();
    await edit(
      page,
      `const now = Date.now(); const placed = now - 21 * 60000;
       s.orders.unshift({ id: "${ORDER}", customer: "me", pharmacyId: "ph-riverside",
         items: [{ variantId: "paracetamol-500", qty: 20, unitPrice: 200 }], fulfilment: "courier",
         courierFee: 6000, serviceFee: 0, payment: "cod",
         address: { recipient: "Rahim A.", phone: "01X-XXXX-1234", line: "House 12, Road 3, Savar Cantonment" },
         rx: { required: false, status: "not_required" }, status: "reserved",
         timeline: [{ status: "reserved", at: placed, by: "patient", note: "placed" }], placedAt: placed });
       s.reservations.push({ id: "RSV-${ORDER}", orderId: "${ORDER}", pharmacyId: "ph-riverside",
         variantId: "paracetamol-500", qty: 20, status: "active", createdAt: placed });
       s.counters.order = 1043;`,
    );
    await page.goto(`/pharmacy/orders/?id=${ORDER}`);

    const patient = await page.context().newPage();
    await patient.goto(`/patient/orders/?id=${ORDER}`);
    const tracking = patient.getByTestId("screen-patient-orders");
    await expect(tracking).toContainText("Reserved");

    const accept = page.getByRole("button", { name: "Accept order" });
    await accept.dblclick();
    await expect(page.getByTestId("detail-status")).toHaveText("Accepted");
    await expect(page.getByText(/accepted/i).first()).toBeVisible();
    const accepted = await page.evaluate(
      ([key, id]) =>
        JSON.parse(localStorage.getItem(key)!).state.orders.find((o: { id: string }) => o.id === id).timeline
          .length as number,
      [STORE, ORDER] as const,
    );
    expect(accepted).toBe(2);
    await expect(tracking).toContainText("Accepted");

    await page.getByRole("button", { name: "Mark dispatched" }).click();
    await expect(page.getByTestId("detail-status")).toHaveText("Dispatched");
    await expect(page.getByRole("tab", { name: /Ready \/ dispatched/ })).toContainText("1");
    await expect(tracking).toContainText("Dispatched");

    // In the Ready / dispatched queue; completing moves it out while the detail pane stays put.
    await page.getByRole("tab", { name: /Ready \/ dispatched/ }).click();
    await expect(page.getByTestId(`order-row-${ORDER}`)).toBeVisible();
    await page.getByRole("button", { name: "Mark completed" }).click();
    await expect(page.getByTestId("detail-status")).toHaveText("Completed");
    await expect(page.getByTestId(`order-row-${ORDER}`)).toHaveCount(0);
    await expect(page.getByTestId("order-detail")).toContainText(ORDER);
    await page.getByRole("tab", { name: /Completed/ }).click();
    await expect(page.getByTestId(`order-row-${ORDER}`)).toBeVisible();
    await expect(tracking).toContainText("Completed");
    expect(errors).toEqual([]);
  });
});

test.describe("Analytics", () => {
  test("daily chart tooltip is reachable and movable from the keyboard", async ({ page }) => {
    await page.goto("/pharmacy/analytics/");
    const chart = page.getByTestId("chart-daily");
    await chart.focus();
    const tip = page.getByTestId("chart-tooltip");
    await expect(tip).toBeVisible();
    const last = await tip.innerText();
    await page.keyboard.press("ArrowLeft");
    await expect(tip).not.toHaveText(last);
    await expect(tip).toContainText("৳");
    await page.keyboard.press("Home");
    const firstText = await tip.innerText();
    await page.keyboard.press("End");
    await expect(tip).toHaveText(last);
    expect(firstText).not.toBe(last);
    await page.keyboard.press("Tab");
    await expect(tip).toHaveCount(0);
  });
});

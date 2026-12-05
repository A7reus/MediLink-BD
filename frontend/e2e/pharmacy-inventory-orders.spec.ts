import { expect, test, type Page } from "@playwright/test";

// F08 — P03 inventory (30:1643 default · 30:2185 after POS sale · 30:2731 adjust drawer) and
// P04 online orders (31:2477 reserved · 31:2871 accepted · 31:3221 dispatched · 31:3566 completed ·
// 31:3681 reject). Cross-portal: the patient order and patient search read the same store.

const STORE = "medilink-bd-demo";
const SHOTS = process.env.F08_SHOTS; // optional screenshot dir for the visual audit
const ORDER = "ML-ORD-1042";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;
const shot = async (page: Page, name: string) => {
  if (SHOTS && !isMobile(page)) await page.screenshot({ path: `${SHOTS}/f08-${name}.png` });
};

/** Mutate the persisted demo world the way another tab (e.g. the patient portal) would. */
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

/** Same records `createOrder` writes for the patient's U05 checkout (20 × Paracetamol, courier). */
async function placePatientOrder(page: Page) {
  await page.goto("/pharmacy/inventory/");
  await expect(page.getByTestId("inv-row-B-2411")).toBeVisible();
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
}

const cells = (page: Page, batch: string) => {
  const row = page.getByTestId(`inv-row-${batch}`);
  return {
    row,
    onHand: row.getByTestId("cell-onhand"),
    reserved: row.getByTestId("cell-reserved"),
    available: row.getByTestId("cell-available"),
  };
};

const storedOrder = (page: Page, id: string) =>
  page.evaluate(
    ([key, oid]) =>
      JSON.parse(localStorage.getItem(key)!).state.orders.find((o: { id: string }) => o.id === oid),
    [STORE, id] as const,
  );

test.describe("P03 inventory", () => {
  test.beforeEach(({ page }) => test.skip(isMobile(page), "staff frames are 1440 web"));

  test("default table, holds, filters and search (30:1643)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/inventory/");
    const para = cells(page, "B-2411");
    await expect(para.available).toHaveText("40");
    await placePatientOrder(page);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Inventory" })).toBeVisible();
    await expect(para.onHand).toHaveText("40");
    await expect(para.reserved).toHaveText("20");
    await expect(para.available).toHaveText("20");
    await expect(cells(page, "B-AML09").available).toHaveText("60");
    await expect(page.getByTestId("inv-row-B-CTZ18")).toContainText("Expired · hidden");
    await expect(page.getByText("Showing 1–11 of 214 products")).toBeVisible();
    await expect(page.getByTestId("chip-expired")).toContainText("1expired · hidden");
    await shot(page, "p03-default");

    await page.getByRole("combobox", { name: "Filter by status" }).selectOption("reserved");
    await expect(page.locator("tbody tr")).toHaveCount(4);
    await page.getByTestId("chip-expired").click();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByTestId("chip-expired").click();
    await page.getByRole("searchbox", { name: "Search inventory" }).fill("ctz");
    await expect(page.locator("tbody tr")).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test("after a POS sale elsewhere the row and banner update live (30:2185)", async ({ page }) => {
    const errors = watchErrors(page);
    await placePatientOrder(page);
    await page.reload();
    const lowBefore = Number((await page.getByTestId("chip-low").innerText()).match(/\d+/)![0]);
    // The POS terminal (another tab) records INV-DEMO-0391: 10 tablets FEFO from B-2411.
    const pos = await page.context().newPage();
    await pos.goto("/pharmacy/pos/");
    await edit(
      pos,
      `const now = Date.now(); const b = s.batches.find((x) => x.id === "ph-riverside:paracetamol-500:B-2411");
       b.onHand -= 10; b.updatedAt = now;
       s.sales.unshift({ id: "INV-DEMO-0391", pharmacyId: "ph-riverside", lines: [{ variantId: "paracetamol-500",
         qty: 10, unitPrice: 200, batchNos: ["B-2411"] }], subtotal: 2000, discountPct: 0, total: 2000,
         payment: "cash", cashReceived: 2000, change: 0, at: now, clientToken: "pos-1" });
       s.counters.invoice = 392;`,
    );
    await pos.close();
    const para = cells(page, "B-2411");
    await expect(para.onHand).toHaveText("30");
    await expect(para.available).toHaveText("10");
    await expect(para.row).toContainText("Low stock");
    await expect(para.row).toContainText("just now");
    await expect(page.getByTestId("sale-banner")).toContainText(
      "Sale INV-DEMO-0391 recorded · stock updated once",
    );
    await expect(page.getByTestId("sale-banner")).toContainText(
      "Paracetamol 500 mg on hand 40 → 30. 20 tablets stay reserved for ML-ORD-1042, so 10 are available in patient search.",
    );
    await expect(page.getByTestId("chip-low")).toContainText(String(lowBefore + 1));
    await shot(page, "p03-after-sale");
    expect(errors).toEqual([]);
  });

  test("adjust stock drawer validates reason and the reserved floor (30:2731)", async ({ page }) => {
    const errors = watchErrors(page);
    await placePatientOrder(page);
    await page.reload();
    await page.getByRole("button", { name: "Adjust stock · Paracetamol 500 mg batch B-2411" }).click();
    const drawer = page.getByRole("dialog", { name: "Adjust stock" });
    await expect(drawer).toContainText("Paracetamol 500 mg · tablet · batch B-2411");
    await expect(drawer.getByRole("navigation")).toContainText("Inventory");
    await expect(drawer).toContainText("Reserved stock can’t go below 20 while ML-ORD-1042 is held.");
    await drawer.getByRole("button", { name: "Decrease on hand by 1" }).click();
    await drawer.getByRole("button", { name: "Decrease on hand by 1" }).click();
    await expect(drawer).toContainText("New on hand: 38 · available: 18");
    await drawer.getByRole("button", { name: "Save adjustment" }).click();
    await expect(drawer).toContainText("Choose a reason for the adjustment.");
    await drawer.getByRole("combobox", { name: "Reason (required)" }).selectOption("damaged");
    await drawer.getByRole("textbox", { name: "Note" }).fill("2 tablets crushed in delivery box");
    await shot(page, "p03-adjust");

    const field = drawer.getByRole("textbox", { name: "Change on hand by" });
    await field.fill("-25");
    await expect(drawer.getByRole("alert")).toContainText("At least 20 units are reserved by online orders.");
    await field.fill("-2");
    await drawer.getByRole("button", { name: "Save adjustment" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByText("Stock adjusted · B-2411 on hand 40 → 38")).toBeVisible();
    await expect(cells(page, "B-2411").onHand).toHaveText("38");
    await page.getByRole("button", { name: "Adjust stock · Paracetamol 500 mg batch B-2411" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "Damaged / broken strip — 2 tablets crushed in delivery box",
    );
    expect(errors).toEqual([]);
  });
});

test.describe("P04 online orders", () => {
  test.beforeEach(({ page }) => test.skip(isMobile(page), "staff frames are 1440 web"));

  test("accept → dispatch → complete consumes the hold once and reaches the patient (31:2477–31:3566)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/orders/");
    await expect(page.getByRole("tab", { name: /Open/ })).toContainText("3");
    await placePatientOrder(page);
    await page.goto(`/pharmacy/orders/?id=${ORDER}`);
    const detail = page.getByTestId("order-detail");
    await expect(page.getByRole("tab", { name: /Open/ })).toContainText("4");
    await expect(page.getByTestId("detail-status")).toHaveText("Reserved · new");
    await expect(detail).toContainText("R*** A***");
    await expect(detail).toContainText("Paracetamol 500 mg · tablet · B-2411");
    await expect(detail).toContainText("Courier is booked when you accept.");
    await expect(detail).toContainText("Accepting does not deduct stock again — it is already held.");
    await shot(page, "p04-reserved");

    const accept = page.getByRole("button", { name: "Accept order" });
    await accept.click();
    await expect(accept).toHaveAttribute("aria-busy", "true");
    await expect(page.getByTestId("detail-status")).toHaveText("Accepted");
    await expect(page.getByTestId("delivery-line")).toContainText("Ref SF-DEMO-88213 · fee ৳60 · pickup");
    await expect(detail).toContainText("Accepted by Rahim A.");
    expect((await storedOrder(page, ORDER)).status).toBe("accepted");
    await shot(page, "p04-accepted");

    await page.getByRole("button", { name: "Mark dispatched" }).click();
    await expect(page.getByTestId("detail-status")).toHaveText("Dispatched");
    await expect(detail).toContainText("Dispatched · SF-DEMO-88213");
    await expect(page.getByRole("tab", { name: /Ready \/ dispatched/ })).toContainText("1");
    expect((await storedOrder(page, ORDER)).courierRef).toBe("SF-DEMO-88213");
    await shot(page, "p04-dispatched");

    await page.getByRole("button", { name: "Mark completed" }).click();
    await expect(page.getByTestId("detail-status")).toHaveText("Completed");
    await expect(detail).toContainText("Completed · ৳100 cash collected");
    await expect(detail).toContainText(
      "Stock consumed once: on hand 40 → 20, reserved 20 → 0, available stays 20.",
    );
    await expect(page.getByRole("tab", { name: /Completed/ })).toContainText("13");
    await expect(page.getByRole("tab", { name: /Open/ })).toContainText("3");
    await shot(page, "p04-completed");
    expect((await storedOrder(page, ORDER)).status).toBe("completed");

    await page.getByRole("link", { name: "View in inventory" }).click();
    await expect(cells(page, "B-2411").onHand).toHaveText("20");
    await expect(cells(page, "B-2411").reserved).toHaveText("0");

    await page.goto("/patient/results/?variant=paracetamol-500&qty=20&radius=20");
    await expect(page.getByTestId("card-ph-riverside")).toContainText("20 tablets available");
    expect(errors).toEqual([]);
  });

  test("reject with a reason releases the hold (31:3681)", async ({ page }) => {
    const errors = watchErrors(page);
    await placePatientOrder(page);
    await page.goto(`/pharmacy/orders/?id=${ORDER}`);
    await page.getByRole("button", { name: "Reject…" }).click();
    const dialog = page.getByRole("alertdialog", { name: `Reject ${ORDER}?` });
    await expect(dialog).toContainText("The 20 tablets held are released immediately");
    await expect(dialog.getByRole("button", { name: "Keep order" })).toBeFocused();
    await shot(page, "p04-reject");
    await dialog.getByRole("radio", { name: "Other" }).check();
    await dialog.getByRole("button", { name: "Reject & release stock" }).click();
    await expect(dialog).toContainText("Add a reason for the patient.");
    await dialog.getByRole("radio", { name: "Stock count mismatch" }).check();
    await dialog.getByRole("button", { name: "Reject & release stock" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId("detail-status")).toHaveText("Rejected · released");
    await expect(page.getByTestId("order-detail")).toContainText("Rejected · Stock count mismatch");
    const stored = await storedOrder(page, ORDER);
    expect([stored.status, stored.reason]).toEqual(["rejected", "Stock count mismatch"]);

    await page.goto("/pharmacy/inventory/");
    await expect(cells(page, "B-2411").available).toHaveText("40");
    await page.goto("/patient/results/?variant=paracetamol-500&qty=20&radius=20");
    await expect(page.getByTestId("card-ph-riverside")).toContainText("40 tablets available");
    expect(errors).toEqual([]);
  });

  test("Rx review shows the SAMPLE placeholder and approves into accepted", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/orders/");
    await page.getByRole("tab", { name: /Rx review/ }).click();
    await page.getByRole("link", { name: "ML-ORD-1035" }).click();
    const detail = page.getByTestId("order-detail");
    await expect(detail).toContainText("Prescription (SAMPLE) · awaiting review");
    await expect(detail).toContainText("M*** H***");
    await page.getByRole("button", { name: "Approve Rx" }).click();
    await expect(page.getByTestId("detail-status")).toHaveText("Accepted");
    await expect(detail).toContainText("Prescription approved by Rahim A.");
    await expect(page.getByRole("tab", { name: /Rx review/ })).toContainText("0");
    expect(errors).toEqual([]);
  });
});

test("mobile: staff inventory and orders render without page overflow", async ({ page }) => {
  test.skip(!isMobile(page), "mobile only");
  const errors = watchErrors(page);
  for (const path of ["/pharmacy/inventory/", "/pharmacy/orders/"]) {
    await page.goto(path);
    await expect(
      page.getByTestId(path.includes("orders") ? "screen-pharmacy-orders" : "screen-pharmacy-inventory"),
    ).toBeVisible();
    const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw).toBeLessThanOrEqual(w);
  }
  expect(errors).toEqual([]);
});

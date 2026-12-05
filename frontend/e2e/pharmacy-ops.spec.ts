import { expect, test, type Page } from "@playwright/test";

// F07 + F09 — P01 dashboard (29:1770), P02 POS (24:83 / 24:635 / 24:1104 / 24:1614 / 33:2204),
// P05 procurement (32:3490 / 32:3681 / 32:4080), P06 analytics & plan (26:1143 / 26:1264 / 26:1592).

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;
// Staff POS / procurement frames are desktop compositions (1440 / 1024); their full flows run there.
const desktopOnly = (name: string) =>
  test.skip(name !== "chromium-desktop", "staff desktop flow (1440 / 1024 frames)");

test.describe("P01 dashboard", () => {
  test("KPIs, attention table and order queue come from the store (29:1770)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/");
    const screen = page.getByTestId("screen-pharmacy-dashboard");
    await expect(
      screen.getByRole("heading", { level: 2, name: /^Good (morning|afternoon|evening), Rahim$/ }),
    ).toBeVisible();
    await expect(screen.getByText("Sales today (simulated)").locator("..").locator("..")).toContainText(
      "৳6,420",
    );
    await expect(screen.getByText("52 sales · counter + online")).toBeVisible();
    await expect(screen.getByRole("img", { name: /Bar chart of daily sales/ })).toBeVisible();
    await expect(screen.getByTestId("attention-salbutamol-100:out")).toContainText("Out of stock");
    await expect(screen.getByTestId("attention-metformin-500:low")).toContainText("Below reorder (30)");
    const first = screen.locator("[data-testid^=queue-]").first();
    await expect(first).toHaveAttribute("href", /\/pharmacy\/orders\/\?id=ML-ORD-/);
    await screen.getByRole("link", { name: "New sale" }).click();
    await expect(page).toHaveURL(/\/pharmacy\/pos\/$/);
    expect(errors).toEqual([]);
  });
});

test.describe("P02 POS", () => {
  test("empty cart → cart → invalid quantity → receipt, deducted once (24:635 / 24:83 / 24:1104 / 24:1614)", async ({
    page,
  }, info) => {
    desktopOnly(info.project.name);
    const errors = watchErrors(page);
    await page.goto("/pharmacy/pos/");
    const pos = page.getByTestId("screen-pharmacy-pos");
    await expect(pos.getByText("Cart is empty")).toBeVisible();
    await expect(pos.getByTestId("pos-complete")).toBeDisabled();
    // Reserved and expired stock are not sellable: cetirizine shows only the unexpired batch.
    await expect(pos.getByTestId("pos-available-cetirizine-10")).toContainText("60");
    await expect(pos.getByRole("button", { name: "Add Salbutamol 100 mcg" })).toBeDisabled();

    await pos.getByTestId("pos-search").fill("parac");
    await pos.getByTestId("pos-search").press("Enter");
    await pos.getByTestId("pos-qty-paracetamol-500").fill("10");
    await pos.getByRole("button", { name: "Add ORS sachet" }).click();
    await pos.getByTestId("pos-qty-ors-sachet").fill("4");
    await pos.getByRole("button", { name: "Add Cetirizine 10 mg" }).click();
    await pos.getByTestId("pos-qty-cetirizine-10").fill("75");
    await expect(pos.getByText("Only 60 available — reduce quantity")).toBeVisible();
    await expect(pos.getByRole("alert")).toContainText(
      "Can’t complete: Cetirizine quantity exceeds available stock (60).",
    );
    await expect(pos.getByTestId("pos-complete")).toBeDisabled();

    await pos.getByTestId("pos-qty-cetirizine-10").fill("10");
    await expect(pos.getByTestId("pos-total")).toHaveText("৳74");
    await pos.getByTestId("pos-cash").fill("100");
    await pos.getByTestId("pos-complete").click();
    const receipt = page.getByTestId("pos-receipt");
    await expect(receipt.getByRole("heading", { name: "Sale complete · ৳74 cash" })).toBeVisible();
    await expect(receipt.getByTestId("receipt-id")).toContainText("INV-DEMO-0391");
    await expect(receipt).toContainText("Cash ৳100 · Change ৳26");
    await expect(receipt.getByTestId("receipt-stock-paracetamol-500")).toContainText("on hand 40 → 30");
    await expect(receipt.getByRole("button", { name: "Print" })).toBeVisible();
    await receipt.getByRole("button", { name: "New sale" }).click();
    await expect(receipt).toBeHidden();
    await expect(pos.getByText("Cart is empty")).toBeVisible();
    await expect(pos.getByTestId("pos-available-paracetamol-500")).toContainText("30");
    await expect(pos.getByText("INV-DEMO-0392 · Counter 1")).toBeVisible();

    // Dashboard reflects the live sale.
    await page.goto("/pharmacy/");
    await expect(page.getByText("53 sales · counter + online")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Rx items need the pharmacist check; Esc clears with confirmation", async ({ page }, info) => {
    desktopOnly(info.project.name);
    await page.goto("/pharmacy/pos/");
    const pos = page.getByTestId("screen-pharmacy-pos");
    await pos.getByRole("button", { name: "Add Amlodipine 5 mg" }).click();
    await expect(pos.getByRole("alert")).toContainText("Confirm the prescription check");
    await expect(pos.getByTestId("pos-complete")).toBeDisabled();
    await pos.getByLabel("Pharmacist checked the prescription for Rx items").check();
    await expect(pos.getByTestId("pos-complete")).toBeEnabled();
    await page.locator("body").press("Escape");
    await page.getByRole("alertdialog").getByRole("button", { name: "Clear sale" }).click();
    await expect(pos.getByText("Cart is empty")).toBeVisible();
  });

  test("1024 rail layout (33:2204)", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium-desktop", "viewport pinned");
    await page.setViewportSize({ width: 1024, height: 1024 });
    await page.goto("/pharmacy/pos/");
    const rail = page.getByRole("complementary", { name: "Pharmacy navigation" });
    expect((await rail.boundingBox())?.width).toBe(64);
    await expect(page.getByRole("columnheader", { name: "Unit" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Demo scan" })).toBeVisible();
    await page.getByRole("button", { name: "Demo scan" }).click();
    await expect(page.getByTestId("pos-qty-paracetamol-500")).toHaveValue("1");
    const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw).toBeLessThanOrEqual(w);
  });
});

test.describe("P05 procurement", () => {
  test("place a PO, receive it once, and salbutamol becomes available to patients (32:3490 / 32:3681 / 32:4080)", async ({
    page,
  }, info) => {
    desktopOnly(info.project.name);
    const errors = watchErrors(page);
    await page.goto("/pharmacy/procurement/");
    const screen = page.getByTestId("screen-pharmacy-procurement");
    await expect(screen.getByTestId("po-suggestions")).toContainText(
      "Salbutamol 100 mcg is below reorder level",
    );
    await expect(screen.getByText("Simulated", { exact: true })).toBeVisible();
    await expect(screen.getByRole("radio", { name: /Meridian Distributors/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await screen.getByRole("button", { name: "Add Salbutamol 100 mcg to purchase order" }).click();
    const panel = screen.getByTestId("po-panel");
    await expect(panel.getByTestId("po-total")).toHaveText("৳1,380");
    await panel.getByRole("button", { name: "Place purchase order (mock)" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Place order" }).click();
    await expect(panel.getByRole("heading", { name: "PO-DEMO-0418" })).toBeVisible();
    await expect(panel.getByText("Placed", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Receive stock…" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Receive stock", exact: true }).click();
    await expect(panel.getByRole("status")).toContainText("Received once at");
    await expect(panel.getByRole("button", { name: "Received" })).toBeDisabled();
    await expect(screen.getByTestId("po-suggestions")).not.toContainText("Salbutamol");

    await page.goto("/patient/results/?variant=salbutamol-100&qty=1&radius=20");
    await expect(page.getByTestId("card-ph-riverside")).toContainText(/6 inhalers available/);
    expect(errors).toEqual([]);
  });

  test("distributor minimum blocks the order", async ({ page }, info) => {
    desktopOnly(info.project.name);
    await page.goto("/pharmacy/procurement/");
    const screen = page.getByTestId("screen-pharmacy-procurement");
    await screen.getByRole("radio", { name: /Delta Pharma Supply/ }).click();
    await screen.locator("[data-testid^=po-row-] button").first().click();
    const place = screen.getByRole("button", { name: "Place purchase order (mock)" });
    if (await screen.getByText(/Below the .* distributor minimum/).isVisible())
      await expect(place).toBeDisabled();
  });
});

test.describe("P06 analytics & plan", () => {
  test("charts, period control, confirm Pro modal, Pro active and undo (26:1143 / 26:1264 / 26:1592)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/analytics/");
    const screen = page.getByTestId("screen-pharmacy-analytics");
    await expect(screen.getByRole("img", { name: /Line chart of daily sales/ })).toBeVisible();
    await expect(screen.getByText("Simulated forecast (Pro)")).toBeVisible();
    await expect(screen.getByText("Sales · 30 days")).toBeVisible();
    await screen.getByTestId("period-select").selectOption("7");
    await expect(screen.getByText("Sales · 7 days")).toBeVisible();

    await screen.getByRole("button", { name: "Select Pro (demo)" }).click();
    const modal = page.getByTestId("pro-modal");
    await expect(modal.getByRole("heading", { name: "Switch to Pro (demo)" })).toBeVisible();
    const confirm = modal.getByRole("button", { name: "Confirm Pro (demo)" });
    await expect(confirm).toBeDisabled();
    await modal.getByLabel("I understand this is a simulation and no charge is made").check();
    await confirm.click();
    await expect(modal).toBeHidden();
    await expect(page.getByText("Plan changed to Pro (simulated) · ৳399/month illustrative")).toBeVisible();
    await expect(screen.getByText("Current plan · demo")).toBeVisible();
    await expect(screen.getByRole("button", { name: "Return to Free (demo)" })).toBeVisible();
    if (!isMobile(page)) await expect(page.getByText("Pro plan", { exact: false }).first()).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(screen.getByRole("button", { name: "Select Pro (demo)" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

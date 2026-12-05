import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { applyAction, type Action } from "../src/domain/actions";
import type { DemoState } from "../src/domain/types";

// F06 — U05 checkout (28:3763 / 28:3899 / 28:4103 / 28:4392 / 35:1276) and U06 orders
// (28:4569 / 28:4696 / 28:4789 / 28:4891 / 39:5309 / 28:5164 / 28:5424 / 35:1354).
// Runs on chromium-desktop (1440, web composition) and chromium-mobile (390).

const STORE = "medilink-bd-demo";
const CHECKOUT = "/patient/checkout/";
const COURIER = `${CHECKOUT}?pharmacy=ph-riverside&variant=paracetamol-500&qty=20&fulfilment=courier`;
const PICKUP = `${CHECKOUT}?pharmacy=ph-riverside&variant=paracetamol-500&qty=20&fulfilment=pickup`;
const RX = `${CHECKOUT}?pharmacy=ph-riverside&variant=amlodipine-5&qty=30&fulfilment=courier`;
const NEW_ID = "ML-ORD-1042";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;

type Envelope = { v: number; savedAt: number; state: DemoState };
const readStore = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as Envelope, STORE);

/** Run a domain action in "another tab" (e.g. the pharmacy portal) and persist it to localStorage. */
async function fromOtherTab(context: BrowserContext, action: Action) {
  const other = await context.newPage();
  await other.goto("/patient/profile/");
  await expect(other.getByTestId("screen-patient-profile")).toBeVisible();
  const env = await readStore(other);
  const result = applyAction(env.state, action, { now: Date.now() });
  if (!result.ok) throw new Error(`${action.type}: ${result.error.message}`);
  await other.evaluate(([key, value]) => localStorage.setItem(key, value), [
    STORE,
    JSON.stringify({ ...env, savedAt: Date.now(), state: result.state }),
  ] as const);
  await other.close();
}

/** The order's card (mobile) or detail panel (web). */
const orderView = (page: Page) => page.getByTestId(isMobile(page) ? "order-card" : "order-detail").first();

async function placeCourierOrder(page: Page) {
  await page.goto(COURIER);
  await page.getByTestId("checkout-confirm").click();
  await expect(page).toHaveURL(new RegExp(`/patient/orders/\\?id=${NEW_ID}$`));
  await expect(orderView(page)).toHaveAttribute("data-status", "reserved");
}

test.describe("U05 checkout", () => {
  test("courier + cash on delivery places one order and lands on its tracking (28:3763 / 28:4103 → 28:4569 / 28:5164)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(COURIER);
    const screen = page.getByTestId("screen-patient-checkout");
    await expect(screen.getByRole("heading", { level: 1 })).toHaveText("Checkout");
    await expect(screen.getByText("Paracetamol 500 mg · Tablet").first()).toBeVisible();
    await expect(page.getByLabel("Recipient (demo)")).toHaveValue("Rahim A.");
    await expect(page.getByLabel("Phone (demo)")).toHaveValue("01X-XXXX-1234");
    await expect(page.getByText("Not required for this item.")).toBeVisible();
    await expect(page.getByTestId("checkout-total").first()).toHaveText("৳100");
    if (isMobile(page)) {
      await expect(page.getByTestId("sticky-total")).toHaveText("৳100 · cash on delivery");
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
    } else {
      await expect(page.getByTestId("order-summary")).toContainText(
        "Reserves stock once. Double-clicks are ignored.",
      );
    }

    // Double-click: the per-mount client token keeps it to one order.
    await page.getByTestId("checkout-confirm").dblclick();
    await expect(page).toHaveURL(new RegExp(`/patient/orders/\\?id=${NEW_ID}$`));
    await expect(page.getByTestId("orders-toast").first()).toHaveText(
      "Order placed · 20 tablets reserved at Riverside",
    );
    const view = orderView(page);
    await expect(view).toContainText(NEW_ID);
    await expect(view.getByTestId("order-status")).toHaveText("Reserved");
    await expect(view).toContainText("Order placed · stock reserved");
    await expect(view).toContainText("Waiting for Riverside to accept");
    await expect(page.getByRole("tab", { name: /Active/ })).toContainText("1");

    const env = await readStore(page);
    const mine = env.state.orders.filter((o) => o.customer === "me");
    expect(mine.filter((o) => o.id === NEW_ID)).toHaveLength(1);
    expect(mine).toHaveLength(4); // 3 seeded + 1 new
    const order = mine.find((o) => o.id === NEW_ID)!;
    expect(order.address).toMatchObject({ recipient: "Rahim A.", phone: "01X-XXXX-1234" });
    expect(order.clientToken).toMatch(/^chk-/);
    expect(env.state.reservations.filter((r) => r.orderId === NEW_ID && r.status === "active")).toHaveLength(
      1,
    );
    expect(errors).toEqual([]);
  });

  test("address validation blocks submit with field errors", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(COURIER);
    await page.getByLabel("Recipient (demo)").fill("");
    await page.getByLabel("Phone (demo)").fill("12");
    await page.getByTestId("checkout-confirm").click();
    await expect(page.getByText("Enter who receives the order.")).toBeVisible();
    await expect(page.getByText("Enter a phone number (demo digits or X).")).toBeVisible();
    await expect(page.getByLabel("Recipient (demo)")).toBeFocused();
    await expect(page.getByLabel("Recipient (demo)")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Phone (demo)")).toHaveAttribute("aria-invalid", "true");
    // Fixing the fields clears the inline errors next to them.
    await page.getByLabel("Recipient (demo)").fill("Karim B.");
    await page.getByLabel("Phone (demo)").fill("01X-XXXX-5678");
    await expect(page.getByText("Enter who receives the order.")).toHaveCount(0);
    await expect(page.getByLabel("Phone (demo)")).not.toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/patient\/checkout\//);
    const env = await readStore(page);
    expect(env.state.orders.some((o) => o.id === NEW_ID)).toBe(false);
    expect(errors).toEqual([]);
  });

  test("pickup shows the hold expiry and pay at pickup (28:3899)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(PICKUP);
    await expect(page.getByTestId("pickup-details")).toContainText(
      /Reservation expires 2 h after confirmation \(until about \d{1,2}:\d{2} [ap]m\)/,
    );
    await expect(page.getByText("Pay at pickup").first()).toBeVisible();
    await expect(page.getByTestId("checkout-total").first()).toHaveText("৳40");
    await page.getByRole("button", { name: "Confirm reservation" }).click();
    await expect(page).toHaveURL(new RegExp(`id=${NEW_ID}$`));
    const view = orderView(page);
    await expect(view).toContainText(/Reserved until \d{1,2}:\d{2} [ap]m/);
    await expect(view).toContainText(isMobile(page) ? "Pay at pickup · ৳40" : "Total · pay at pickup৳40");
    expect(errors).toEqual([]);
  });

  test("cold-chain items are pickup-only", async ({ page }) => {
    await page.goto(`${CHECKOUT}?pharmacy=ph-riverside&variant=insulin-glargine&qty=1&fulfilment=courier`);
    await expect(page.getByText("Cold-chain item · pickup only")).toBeVisible();
    await expect(page.getByRole("radio", { name: /Courier delivery/ })).toBeDisabled();
    await expect(page.getByRole("radio", { name: /Pickup at Riverside/ })).toBeChecked();
  });

  test("mobile wallet (mock) confirms in a dialog and never asks for credentials", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(COURIER);
    await page.getByText("Mobile wallet (mock)").first().click();
    await page.getByTestId("checkout-confirm").click();
    const dialog = page.getByRole("alertdialog", { name: "Simulated wallet payment" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("input")).toHaveCount(0);
    await dialog.getByTestId("wallet-confirm").click();
    await expect(page).toHaveURL(new RegExp(`id=${NEW_ID}$`));
    await expect(orderView(page)).toContainText(
      isMobile(page) ? "Mobile wallet (mock) · ৳100 paid (simulated)" : "Total · mobile wallet (mock)৳100",
    );
    const order = (await readStore(page)).state.orders.find((o) => o.id === NEW_ID)!;
    expect(order.payment).toBe("wallet");
    expect(errors).toEqual([]);
  });

  test("Rx item: sample prescription only, order goes to review (28:4392)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(RX);
    await expect(page.getByText("Amlodipine needs pharmacist review")).toBeVisible();
    await page.getByRole("button", { name: "Place order for review" }).click();
    await expect(page.getByText("Add a sample prescription to place this order.")).toBeVisible();

    await page.getByRole("button", { name: /Add prescription photo/ }).click();
    const dialog = page.getByRole("dialog", { name: "Choose a sample prescription" });
    await expect(dialog.locator('input[type="file"]')).toHaveCount(0);
    await dialog.getByText("Fictional sample · printed").click();
    await dialog.getByTestId("sample-attach").click();
    // Simulated upload: uploading (status) → done.
    const upload = page.getByTestId("rx-upload");
    await expect(upload).toHaveAttribute("data-upload", "uploading");
    await expect(upload).toContainText("Uploading prescription-demo-2.png");
    await expect(upload).toHaveAttribute("data-upload", "done");
    await expect(page.getByText("prescription-demo-2.png")).toBeVisible();
    await page.getByRole("button", { name: "Place order for review" }).click();

    await expect(page).toHaveURL(new RegExp(`id=${NEW_ID}$`));
    const view = orderView(page);
    await expect(view.getByTestId("order-status")).toHaveText("Prescription review");
    await expect(view).toContainText("Prescription prescription-demo-2.png · awaiting pharmacist review");
    const order = (await readStore(page)).state.orders.find((o) => o.id === NEW_ID)!;
    expect(order.status).toBe("rx_review");
    expect(order.rx).toMatchObject({
      required: true,
      status: "pending",
      document: "prescription-demo-2.png",
    });
    expect(errors).toEqual([]);
  });

  test("?demo=stock-changed shows revalidation and can reserve what is left (35:1276)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${COURIER}&demo=stock-changed`);
    const card = page.getByTestId("revalidation");
    await expect(card).toContainText("Stock changed while you were checking out");
    await expect(card).toContainText("Nothing has been reserved or charged.");
    await card.getByRole("button", { name: "Reserve 12 instead" }).click();
    await expect(page).toHaveURL(/qty=12/);
    await expect(page.getByTestId("revalidation")).toHaveCount(0);
    await expect(page.getByTestId("checkout-total").first()).toHaveText("৳84");
    expect(errors).toEqual([]);
  });

  test("live: stock sold in another tab flips the open checkout into revalidation", async ({
    page,
    context,
  }) => {
    const errors = watchErrors(page);
    await page.goto(COURIER);
    await expect(page.getByTestId("checkout-confirm")).toBeVisible();
    // Riverside's only paracetamol batch (B-2411) drops from 40 to 8.
    await fromOtherTab(context, {
      type: "inventory/adjust",
      input: { batchId: "ph-riverside:paracetamol-500:B-2411", newOnHand: 8, reason: "Counted" },
    });
    const card = page.getByTestId("revalidation");
    await expect(card).toContainText("Stock changed while you were checking out");
    await expect(card.getByRole("button", { name: "Reserve 8 instead" })).toBeVisible();
    await card.getByRole("link", { name: "Find another pharmacy" }).click();
    await expect(page).toHaveURL(/\/patient\/results\/\?variant=paracetamol-500&qty=20&radius=20/);
    expect(errors).toEqual([]);
  });

  test("two clicks in the same tick reserve stock once (pending guard + idempotent domain)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(COURIER);
    const confirm = page.getByTestId("checkout-confirm");
    await expect(confirm).toBeEnabled();
    // Both clicks land before React re-renders the pending state.
    await confirm.evaluate((b: HTMLButtonElement) => {
      b.click();
      b.click();
    });
    await expect(page).toHaveURL(new RegExp(`/patient/orders/\\?id=${NEW_ID}$`));
    const env = await readStore(page);
    const mine = env.state.orders.filter((o) => o.customer === "me");
    expect(mine).toHaveLength(4);
    expect(mine.filter((o) => o.id === NEW_ID)).toHaveLength(1);
    expect(env.state.reservations.filter((r) => r.orderId === NEW_ID)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("pickup ⇄ courier swaps the step in place and keeps the entered address", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(COURIER);
    await page.getByLabel("Recipient (demo)").fill("Karim B.");
    await page.getByLabel("Address (demo)").fill("House 9, Road 2");
    await page.getByRole("radio", { name: /Pickup at Riverside/ }).click();
    await expect(page).toHaveURL(/fulfilment=pickup/);
    await expect(page.getByTestId("pickup-details")).toBeVisible();
    await expect(page.getByTestId("address-fields")).toHaveCount(0);
    await expect(page.getByTestId("checkout-total").first()).toHaveText("৳40");

    await page.getByRole("radio", { name: /Courier delivery/ }).click();
    await expect(page).toHaveURL(/fulfilment=courier/);
    await expect(page.getByTestId("pickup-details")).toHaveCount(0);
    await expect(page.getByLabel("Recipient (demo)")).toHaveValue("Karim B.");
    await expect(page.getByLabel("Address (demo)")).toHaveValue("House 9, Road 2");
    await expect(page.getByTestId("checkout-total").first()).toHaveText("৳100");
    expect(errors).toEqual([]);
  });

  test("Rx upload: uploading → error → retry → done (?demo=upload-fails)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${RX}&demo=upload-fails`);
    await page.getByRole("button", { name: /Add prescription photo/ }).click();
    await page.getByTestId("sample-attach").click();
    const upload = page.getByTestId("rx-upload");
    await expect(upload).toHaveAttribute("data-upload", "uploading");
    await expect(upload).toHaveAttribute("data-upload", "error");
    await expect(upload.getByRole("alert")).toContainText("Upload failed (demo). Nothing was sent");
    // Placing the order while the upload failed is blocked and points at the upload.
    await page.getByRole("button", { name: "Place order for review" }).click();
    await expect(page).toHaveURL(/\/patient\/checkout\//);
    await expect(upload).toBeFocused();

    await upload.getByTestId("rx-retry").click();
    await expect(upload).toHaveAttribute("data-upload", "uploading");
    await expect(upload).toHaveAttribute("data-upload", "done");
    await expect(upload).toContainText("prescription-demo.jpg");
    await page.getByRole("button", { name: "Place order for review" }).click();
    await expect(page).toHaveURL(new RegExp(`id=${NEW_ID}$`));
    const order = (await readStore(page)).state.orders.find((o) => o.id === NEW_ID)!;
    expect(order.rx).toMatchObject({ required: true, status: "pending", document: "prescription-demo.jpg" });
    expect(errors).toEqual([]);
  });

  test("an incomplete link shows a recovery state", async ({ page }) => {
    await page.goto(`${CHECKOUT}?pharmacy=ph-riverside`);
    await expect(page.getByText("This checkout link is incomplete")).toBeVisible();
    await expect(page.getByTestId("portal-patient").getByTestId("screen-patient-checkout")).toBeVisible();
    await expect(page.getByRole("link", { name: "Find a medicine" })).toBeVisible();
  });
});

test.describe("U06 orders", () => {
  test("empty active tab, counts and seeded history (28:4891 / 28:5424)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/orders/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Orders");
    await expect(page.getByRole("tab", { name: /Active/ })).toContainText("0");
    await expect(page.getByRole("tab", { name: /Completed/ })).toContainText("3");
    await expect(page.getByRole("tab", { name: /Cancelled/ })).toContainText("0");
    if (isMobile(page)) {
      await expect(page.getByText("No active orders")).toBeVisible();
      await page.getByRole("link", { name: "Find a medicine" }).click();
      await expect(page).toHaveURL(/\/patient\/medicines\//);
      await page.goto("/patient/orders/");
    }
    await page.getByRole("tab", { name: /Completed/ }).click();
    await expect(page).toHaveURL(/tab=completed/);
    await expect(page.getByTestId("order-row-ML-ORD-0941")).toContainText("ML-ORD-0941 · Central Care");
    await expect(page.getByTestId("order-row-ML-ORD-0941")).toContainText("Cetirizine 10 mg × 10 · pickup");
    await page.getByTestId("order-row-ML-ORD-0941").click();
    await expect(page).toHaveURL(/id=ML-ORD-0941/);
    const view = orderView(page);
    await expect(view.getByTestId("order-status")).toHaveText("Completed");
    await expect(view).toContainText("Picked up · order completed");
    await expect(view.getByRole("link", { name: "Order again" })).toHaveAttribute(
      "href",
      "/patient/pharmacy/?id=ph-central&variant=cetirizine-10&qty=10&fulfilment=pickup",
    );
    expect(errors).toEqual([]);
  });

  test("unknown id shows not found", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/orders/?id=ML-ORD-9999");
    await expect(page.getByTestId("order-not-found")).toContainText("Order not found");
    await page.getByRole("link", { name: "View all orders" }).click();
    await expect(page).toHaveURL(/\/patient\/orders\/$/);
    expect(errors).toEqual([]);
  });

  test("cancel releases the hold once, undo restores it (28:4789)", async ({ page }) => {
    const errors = watchErrors(page);
    await placeCourierOrder(page);
    // "Keep order" closes the confirmation without touching the order.
    await orderView(page).getByRole("button", { name: "Cancel order" }).click();
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog")).first();
    await expect(dialog).toContainText("Cancel this order?");
    await dialog.getByRole("button", { name: "Keep order" }).click();
    await expect(dialog).toBeHidden();
    await expect(orderView(page)).toHaveAttribute("data-status", "reserved");
    expect((await readStore(page)).state.orders.find((o) => o.id === NEW_ID)!.status).toBe("reserved");

    await orderView(page).getByRole("button", { name: "Cancel order" }).click();
    await expect(dialog).toContainText("Cancel this order?");
    await dialog.getByRole("button", { name: "Cancel order" }).click();

    const view = orderView(page);
    await expect(view).toHaveAttribute("data-status", "cancelled");
    await expect(view).toContainText("Cancelled by you · reserved stock released");
    await expect(page.getByTestId("orders-toast").first()).toHaveText(
      "Order cancelled · 20 tablets released at Riverside",
    );
    await expect(page.getByRole("tab", { name: /Cancelled/ })).toContainText("1");
    let env = await readStore(page);
    expect(env.state.reservations.filter((r) => r.orderId === NEW_ID).map((r) => r.status)).toEqual([
      "released",
    ]);

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(view).toHaveAttribute("data-status", "reserved");
    await expect(page.getByTestId("orders-toast").first()).toHaveText(
      "Order restored · 20 tablets reserved again",
    );
    env = await readStore(page);
    expect(env.state.reservations.filter((r) => r.orderId === NEW_ID && r.status === "active")).toHaveLength(
      1,
    );
    expect(errors).toEqual([]);
  });

  test("live: pharmacy accept → dispatch → complete updates the open order (28:4696 / 39:5309)", async ({
    page,
    context,
  }) => {
    const errors = watchErrors(page);
    await placeCourierOrder(page);
    const view = orderView(page);
    const live = page.getByTestId("orders-live");

    const timeline = view.getByTestId("order-timeline");
    const stepsBefore = await timeline.locator("li").count();
    await fromOtherTab(context, { type: "order/transition", orderId: NEW_ID, action: { type: "accept" } });
    await expect(view).toHaveAttribute("data-status", "accepted");
    await expect(view).toContainText("Accepted by Riverside");
    // In place: same card, same number of steps, the previous step is retained as done.
    await expect(timeline.locator("li")).toHaveCount(stepsBefore);
    await expect(timeline.locator("li").first()).toContainText("Order placed · stock reserved");
    await expect(view.getByTestId("order-status")).toHaveText("Accepted");
    await expect(live).toHaveText(`Order ${NEW_ID}: Accepted.`);

    await fromOtherTab(context, { type: "order/transition", orderId: NEW_ID, action: { type: "dispatch" } });
    await expect(view).toHaveAttribute("data-status", "dispatched");
    await expect(view).toContainText("Dispatched · courier SF-DEMO-88213");
    await expect(view.getByRole("button", { name: "Cancel order" })).toBeDisabled();
    await expect(view).toContainText(
      "Dispatched orders can’t be cancelled in the app. Contact the pharmacy.",
    );
    await expect(live).toHaveText(`Order ${NEW_ID}: Dispatched.`);

    await fromOtherTab(context, { type: "order/transition", orderId: NEW_ID, action: { type: "complete" } });
    await expect(view).toHaveAttribute("data-status", "completed");
    await expect(view.getByTestId("order-status")).toHaveText("Completed");
    await expect(view.getByRole("link", { name: "Order again" })).toHaveAttribute(
      "href",
      "/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20&fulfilment=courier",
    );
    await expect(page.getByRole("tab", { name: /Completed/ })).toContainText("4");

    // Stock was consumed once at completion.
    const env = await readStore(page);
    expect(env.state.reservations.filter((r) => r.orderId === NEW_ID).map((r) => r.status)).toEqual([
      "consumed",
    ]);
    expect(errors).toEqual([]);
  });

  test("live: prescription rejected by the pharmacy (35:1354)", async ({ page, context }) => {
    const errors = watchErrors(page);
    await page.goto(RX);
    await page.getByRole("button", { name: /Add prescription photo/ }).click();
    await page.getByTestId("sample-attach").click();
    await expect(page.getByTestId("rx-upload")).toHaveAttribute("data-upload", "done");
    await page.getByRole("button", { name: "Place order for review" }).click();
    await expect(page).toHaveURL(new RegExp(`id=${NEW_ID}$`));

    await fromOtherTab(context, {
      type: "order/transition",
      orderId: NEW_ID,
      action: { type: "reject_rx", reason: "The prescription is unreadable." },
    });
    const root = isMobile(page) ? page.getByTestId("order-rejected") : page.getByTestId("order-detail");
    await expect(root.getByTestId("order-status")).toHaveText("Rejected");
    await expect(root).toContainText("Prescription not approved · hold released");
    await expect(root).toContainText("Riverside couldn’t approve the prescription");
    if (!isMobile(page))
      await expect(root.getByRole("link", { name: "Upload a new prescription" })).toHaveAttribute(
        "href",
        "/patient/checkout/?pharmacy=ph-riverside&variant=amlodipine-5&qty=30&fulfilment=courier",
      );
    await expect(page.getByTestId("orders-live")).toHaveText(`Order ${NEW_ID}: Rejected.`);
    if (isMobile(page)) await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Order ${NEW_ID}`);
    const env = await readStore(page);
    expect(env.state.reservations.filter((r) => r.orderId === NEW_ID).map((r) => r.status)).toEqual([
      "released",
    ]);
    expect(errors).toEqual([]);
  });

  test("notifications sheet lists the new order and links to it", async ({ page }) => {
    const errors = watchErrors(page);
    await placeCourierOrder(page);
    await page.goto("/patient/");
    await page.getByRole("button", { name: "Notifications" }).first().click();
    const sheet = page.getByTestId("notifications-sheet");
    await expect(sheet).toContainText(`${NEW_ID}`);
    await sheet.getByRole("link", { name: new RegExp(NEW_ID) }).click();
    await expect(page).toHaveURL(new RegExp(`/patient/orders/\\?id=${NEW_ID}$`));
    await expect(orderView(page)).toHaveAttribute("data-status", "reserved");
    expect(errors).toEqual([]);
  });
});

import { expect, test } from "@playwright/test";

// U7 — procurement: supplier comparison highlights, PO confirmation dialog, receive exactly once.

const STORE = "medilink-bd-demo";
type Snap = {
  batches: { pharmacyId: string; variantId: string; onHand: number }[];
  adjustments: { reason: string }[];
  purchaseOrders: { id: string; status: string }[];
};

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "1440 staff layout flow");
});

test("comparison highlights, PO confirmation and a single receipt", async ({ page }) => {
  await page.goto("/pharmacy/procurement/");
  const screen = page.getByTestId("screen-pharmacy-procurement");
  const snap = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).state as Snap, STORE);
  const onHand = (s: Snap) =>
    s.batches
      .filter((b) => b.pharmacyId === "ph-riverside" && b.variantId === "salbutamol-100")
      .reduce((n, b) => n + b.onHand, 0);

  // supplier comparison: fastest delivery and lowest minimum are labelled on the distributor cards
  await expect(screen.getByRole("radiogroup").getByText("Fastest delivery").first()).toBeVisible();
  await expect(screen.getByRole("radiogroup").getByText("Lowest minimum")).toHaveCount(1);
  await expect(screen.locator("[data-testid^=po-best-]").first()).toHaveText("Best price");

  await page.waitForFunction((k) => localStorage.getItem(k) !== null, STORE);
  const before = onHand(await snap());

  await screen.getByRole("button", { name: "Add Salbutamol 100 mcg to purchase order" }).click();
  const panel = screen.getByTestId("po-panel");
  await panel.getByRole("button", { name: "Place purchase order (mock)" }).click();
  const placeDlg = page.getByRole("alertdialog", { name: /Place purchase order with Meridian/ });
  await expect(placeDlg).toContainText("Salbutamol 100 mcg");
  await expect(placeDlg).toContainText("৳1,380");
  await placeDlg.getByRole("button", { name: "Place order" }).dblclick();
  await expect(placeDlg).toBeHidden();
  await expect(panel.getByRole("heading", { name: "PO-DEMO-0418" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "PO-DEMO-0418 placed" })).toBeVisible();
  expect((await snap()).purchaseOrders.filter((p) => p.id.startsWith("PO-DEMO-0418"))).toHaveLength(1);

  await panel.getByRole("button", { name: "Receive stock…" }).click();
  const recv = page.getByRole("alertdialog", { name: "Receive PO-DEMO-0418 into inventory?" });
  await recv.getByRole("button", { name: "Receive stock", exact: true }).dblclick();
  await expect(recv).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "PO-DEMO-0418 received" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Received" })).toBeDisabled();
  await expect(panel.getByRole("button", { name: "Receive stock…" })).toHaveCount(0);

  const s = await snap();
  expect(s.adjustments.filter((a) => a.reason === "Received PO-DEMO-0418")).toHaveLength(1);
  expect(s.purchaseOrders.find((p) => p.id === "PO-DEMO-0418")!.status).toBe("received");
  const added = onHand(s) - before;
  expect(added).toBeGreaterThan(0);

  // a reload cannot receive it again
  await page.reload();
  await screen.getByRole("button", { name: "View PO-DEMO-0418" }).click();
  await expect(panel.getByRole("button", { name: "Receive stock…" })).toHaveCount(0);
  expect(onHand(await snap()) - before).toBe(added);
});

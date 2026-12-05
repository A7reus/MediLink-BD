import { expect, test, type Page } from "@playwright/test";
import { createBloodRequest, requestsForDonor } from "../src/domain/blood/blood";
import type { DemoState } from "../src/domain/types";

// F12 — institution portal: I01 dashboard (32:5656), I02 blood inventory (33:1466 / 33:1586) and
// I03 request management (27:2 / 27:1271 / 27:455 / 27:1486 / 27:886 / 33:2645), plus
// cross-portal propagation (patient request state, donor visibility, recognition, stock).

const STORE = "medilink-bd-demo";
const ME = "D02";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function store(page: Page): Promise<DemoState> {
  const raw = await page.evaluate((k) => localStorage.getItem(k), STORE);
  return JSON.parse(raw!).state as DemoState;
}

async function noHorizontalOverflow(page: Page) {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(page.viewportSize()!.width);
}

/**
 * The patient creates REQ-2412 through U07 (blood/create); the facility sees it pending
 * verification (27:2). Apply the same domain action to the persisted demo state.
 */
test.beforeEach(async ({ page }) => {
  await page.goto("/institution/");
  await page.waitForFunction((k) => localStorage.getItem(k) !== null, STORE);
  const raw = await page.evaluate((k) => localStorage.getItem(k)!, STORE);
  const env = JSON.parse(raw);
  const now = Date.now();
  const res = createBloodRequest(
    env.state,
    {
      clientToken: "e2e-req-2412",
      group: "B+",
      component: "red_cells",
      units: 2,
      institutionId: "inst-savar",
      neededBy: now + 90 * 60_000,
      urgency: "urgent",
      radiusKm: 5,
      contact: "facility",
      notes: "Medicine ward (demo)",
      consent: true,
    },
    { now },
  );
  if (!res.ok) throw new Error(res.error.message);
  expect(res.state.requests[0].id).toBe("REQ-2412");
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [
    STORE,
    JSON.stringify({ ...env, state: res.state, savedAt: now }),
  ] as const);
});

const desktopOnly = (info: { project: { name: string } }) =>
  test.skip(info.project.name !== "chromium-desktop", "1440 staff layout flow");

test.describe("I01 dashboard", () => {
  test("KPIs, triage, stock summary and activity come from the store (32:5656)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/institution/");
    const screen = page.getByTestId("screen-institution-dashboard");
    await expect(screen.getByRole("heading", { level: 2 })).toHaveText("Savar Health Centre · blood bank");
    await expect(screen.getByText("Active requests")).toBeVisible();
    await expect(screen.getByText("REQ-2412 · since", { exact: false })).toBeVisible();
    await expect(screen.getByText("commitments, not units")).toBeVisible();
    const triage = screen.getByRole("link", { name: /REQ-/ });
    await expect(triage.first()).toContainText("REQ-2412");
    await expect(triage.first()).toContainText("Pending verification");
    await expect(screen.getByRole("link", { name: "4 groups low or empty" })).toBeVisible();
    await expect(screen.getByText("Recent activity")).toBeVisible();
    await noHorizontalOverflow(page);
    await triage.first().click();
    await expect(page).toHaveURL(/\/institution\/requests\/\?id=REQ-2412/);
    await expect(page.getByTestId("request-detail")).toContainText("Pending verification");
    expect(errors).toEqual([]);
  });
});

test.describe("I02 blood inventory", () => {
  test("table, flags and audited adjust drawer with validation (33:1466 / 33:1586)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/institution/inventory/");
    const screen = page.getByTestId("screen-institution-inventory");
    await expect(screen.getByText("Shortage: B− and AB− red cells, low B+ and O−")).toBeVisible();
    await expect(screen.getByText(/REQ-2412 needs 2 units B\+ red cells (today|tomorrow)/)).toBeVisible();
    const bplus = screen.getByTestId("stock-B+-red_cells");
    await expect(bplus).toContainText("Low");
    await expect(screen.getByTestId("stock-B--red_cells")).toContainText("Shortage");
    await expect(screen.getByTestId("stock-AB--red_cells")).toContainText("None available");
    await expect(screen.getByTestId("stock-B+-platelets")).toContainText("Expiring");
    await noHorizontalOverflow(page);

    await bplus.getByRole("button", { name: "Adjust B+ red cells" }).click();
    const drawer = page.getByRole("dialog", { name: "Adjust B+ red cells" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("Pending 1 → 0 · available 4 → 5")).toBeVisible();
    // approve more than pending screening
    await drawer.getByRole("button", { name: "More units" }).click();
    await drawer.getByRole("button", { name: "Approve 2 units" }).click();
    await expect(drawer.getByText("Only 1 units are pending screening.")).toBeVisible();
    await drawer.getByRole("button", { name: "Fewer units" }).click();
    // remove without a reason, then more than unreserved
    await drawer.getByRole("radio", { name: "Remove" }).click();
    await drawer.getByRole("button", { name: "Remove 1 unit" }).click();
    await expect(drawer.getByText("Choose a reason for the audit log.")).toBeVisible();
    // add with a past expiry
    await drawer.getByRole("radio", { name: "Add collected" }).click();
    await drawer.getByLabel("Expiry").fill("2020-01-01");
    await drawer
      .getByLabel("Reason (required)")
      .selectOption({ label: "Collected from walk-in donor (demo)" });
    await drawer.getByRole("button", { name: "Add 1 unit" }).click();
    await expect(drawer.getByText("Expired units can't be added as available.")).toBeVisible();
    // approve the screened unit
    await drawer.getByRole("radio", { name: "Approve screened" }).click();
    await drawer.getByRole("button", { name: "Approve 1 unit" }).click();
    // audit-friendly review before anything is written
    const review = drawer.getByTestId("adjust-review");
    await expect(review).toContainText("4 → 5");
    await expect(review).toContainText("Pending screening");
    await drawer.getByRole("button", { name: "Confirm adjustment" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByText("Stock updated · B+ red cells")).toBeVisible();
    await expect(bplus.getByRole("cell").nth(1)).toHaveText("5");
    await expect(bplus.getByRole("cell").nth(3)).toHaveText("0");
    const s = await store(page);
    expect(s.bloodAdjustments.at(-1)).toMatchObject({ kind: "approve", units: 1 });
    expect(errors).toEqual([]);
  });
});

test.describe("I03 request management", () => {
  test("verify → coordinate → confirm donations → fulfilled, with cross-portal effects", async ({
    page,
  }, info) => {
    desktopOnly(info);
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    await page.goto("/institution/requests/");
    const screen = page.getByTestId("screen-institution-requests");
    const nav = page.getByRole("complementary", { name: "Institution navigation" });
    await expect(nav.getByRole("link", { name: "Requests (5)" })).toBeVisible();
    await expect(screen.getByRole("tab", { name: /Needs verification/ })).toContainText("1");

    // 27:2 pending verification (selected by default)
    const detail = screen.getByTestId("request-detail");
    await expect(detail.getByRole("heading", { name: "REQ-2412" })).toBeVisible();
    await expect(detail.getByText("Pending verification").first()).toBeVisible();
    await expect(detail).toContainText("R*** A*** · masked");
    let s = await store(page);
    expect(requestsForDonor(s, ME).map((r) => r.id)).not.toContain("REQ-2412");
    const verify = detail.getByRole("button", { name: "Verify & broadcast" });
    await expect(verify).toBeDisabled();
    for (const c of ["Patient is under care", "Blood group matches", "Clinical team confirmed"])
      await detail.getByText(c).click();

    // 27:1271 confirm verification dialog
    await verify.click();
    const dlg = page.getByRole("alertdialog", { name: "Verify REQ-2412 and broadcast?" });
    await expect(dlg).toContainText("About 8 opted-in, available donors will be notified (simulated).");
    await dlg.getByRole("button", { name: "Verify & broadcast" }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByText("REQ-2412 verified · broadcast to ~8 donors")).toBeVisible();
    await expect(screen.getByTestId("queue-REQ-2412")).toContainText("Searching · ~8 notified");
    s = await store(page);
    expect(s.requests.find((r) => r.id === "REQ-2412")).toMatchObject({ status: "searching", notified: 8 });
    // donor portal visibility (U09 rule) — the demo donor now sees the verified request
    expect(requestsForDonor(s, ME).map((r) => r.id)).toContain("REQ-2412");

    // 27:455 coordinating: simulated volunteer #D01 accepts, #D03 declines
    const d01 = detail.getByTestId("volunteer-D01");
    await expect(d01).toContainText("Accepted", { timeout: 20_000 });
    await d01.getByRole("button", { name: "Schedule screening" }).click();
    await expect(d01).toContainText("Scheduled");
    await expect(screen.getByTestId("queue-REQ-2412")).toContainText("Scheduled · 1");
    await d01.getByRole("button", { name: "Record screening" }).click();
    await page
      .getByRole("dialog", { name: "Record screening for #D01" })
      .getByRole("button", { name: "Passed · confirm donation" })
      .click();

    // 27:1486 confirm donation dialog
    const confirm = page.getByRole("alertdialog", { name: "Confirm donation for #D01?" });
    await expect(confirm).toContainText("pending screening");
    await confirm.getByRole("button", { name: "Confirm donation" }).click();
    await expect(confirm).toBeHidden();
    await expect(d01).toContainText("Donation confirmed");
    await expect(screen.getByTestId("queue-REQ-2412")).toContainText("1 of 2 confirmed");
    await expect(detail.getByRole("progressbar", { name: "Facility-confirmed units" })).toHaveAttribute(
      "aria-valuenow",
      "1",
    );
    await expect(detail.getByTestId("volunteer-D03")).toContainText("Declined", { timeout: 20_000 });
    s = await store(page);
    expect(s.donors.find((d) => d.id === "D01")!.recognition.points).toBe(60);

    // widen the search so #D08 (Dhamrai cell, ≈ 8.2 km) is reached and accepts
    await detail.getByRole("button", { name: "Expand to 10 km" }).click();
    const d08 = detail.getByTestId("volunteer-D08");
    await expect(d08).toContainText("Accepted", { timeout: 20_000 });
    await d08.getByRole("button", { name: "Confirm donation…" }).click();
    await page
      .getByRole("alertdialog", { name: "Confirm donation for #D08?" })
      .getByRole("button", { name: "Confirm donation" })
      .click();

    // 27:886 fulfilled & closed
    await expect(detail.getByText("Fulfilled", { exact: true })).toBeVisible();
    await expect(detail).toContainText("Request fulfilled · broadcast stopped");
    await expect(detail.getByRole("button", { name: "Closed" })).toBeDisabled();
    await expect(nav.getByRole("link", { name: "Requests (4)" })).toBeVisible();
    s = await store(page);
    const r = s.requests.find((x) => x.id === "REQ-2412")!;
    expect(r.status).toBe("fulfilled");
    expect(requestsForDonor(s, ME).map((x) => x.id)).not.toContain("REQ-2412");
    expect(s.donors.find((d) => d.id === "D01")!.recognition.points).toBe(60);

    // I02 pending screening increased by the two collected units
    await detail.getByRole("link", { name: "View in blood inventory" }).click();
    const bplus = page.getByTestId("stock-B+-red_cells");
    await expect(bplus.getByRole("cell").nth(3)).toHaveText("3");
    await expect(bplus.getByRole("cell").nth(1)).toHaveText("4");
    expect(errors).toEqual([]);
  });

  test("reject with a required reason", async ({ page }, info) => {
    desktopOnly(info);
    const errors = watchErrors(page);
    await page.goto("/institution/requests/?id=REQ-2412");
    const detail = page.getByTestId("request-detail");
    await detail.getByRole("button", { name: "Reject…" }).click();
    const dlg = page.getByRole("alertdialog", { name: "Reject REQ-2412?" });
    await dlg.getByRole("button", { name: "Reject request" }).click();
    await expect(dlg.getByText("Choose a reason for the requester.")).toBeVisible();
    await dlg.getByLabel("Reason").selectOption({ label: "Duplicate request" });
    await dlg.getByRole("button", { name: "Reject request" }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId("queue-REQ-2412")).toHaveCount(0);
    await page.getByRole("tab", { name: /Closed/ }).click();
    await expect(page.getByTestId("queue-REQ-2412")).toContainText("Rejected · duplicate");
    await expect(detail).toContainText("Rejected · duplicate");
    const s = await store(page);
    expect(s.requests.find((r) => r.id === "REQ-2412")).toMatchObject({
      status: "rejected",
      reason: "Duplicate request",
      notified: 0,
    });
    expect(errors).toEqual([]);
  });

  test("1024 collapsed rail hides secondary columns (33:2645)", async ({ page }, info) => {
    desktopOnly(info);
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/institution/requests/");
    const rail = page.getByRole("complementary", { name: "Institution navigation" });
    expect((await rail.boundingBox())?.width).toBe(64);
    await expect(page.getByRole("columnheader", { name: "Confirmed" })).toBeHidden();
    await expect(page.getByTestId("request-detail")).toContainText("REQ-2412");
    await noHorizontalOverflow(page);
  });

  test("mobile: queue then detail with a way back", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium-mobile", "390 layout");
    const errors = watchErrors(page);
    await page.goto("/institution/requests/");
    await expect(page.getByTestId("request-detail")).toBeHidden();
    await page
      .getByTestId("queue-REQ-2412")
      .getByRole("button", { name: /REQ-2412/ })
      .click();
    await expect(page.getByTestId("request-detail")).toBeVisible();
    await noHorizontalOverflow(page);
    await page.getByRole("button", { name: "Back to queue" }).click();
    await expect(page.getByTestId("queue-REQ-2412")).toBeVisible();
    expect(errors).toEqual([]);
  });
});

import { expect, test, type Page } from "@playwright/test";
import { createBloodRequest } from "../src/domain/blood/blood";

// U7 — institution staff feedback: live indicators across tabs, verify / confirm-donation
// pending → done feedback with toasts, and the audit summary before a stock adjustment.

const STORE = "medilink-bd-demo";

async function seedRequest(page: Page) {
  await page.goto("/institution/");
  await page.waitForFunction((k) => localStorage.getItem(k) !== null, STORE);
  const raw = await page.evaluate((k) => localStorage.getItem(k)!, STORE);
  const env = JSON.parse(raw);
  const now = Date.now();
  const res = createBloodRequest(
    env.state,
    {
      clientToken: "e2e-u7-req",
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
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [
    STORE,
    JSON.stringify({ ...env, state: res.state, savedAt: now }),
  ] as const);
  return res.state.requests[0].id;
}

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "chromium-desktop", "1440 staff layout flow");
});

test("verify and confirm donation give pending → done feedback; the dashboard updates live", async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const id = await seedRequest(page);

  // A second tab keeps the dashboard open: its indicators must follow the actions without reload.
  const dash = await context.newPage();
  await dash.goto("/institution/");
  const kpi = dash.getByTestId("screen-institution-dashboard").locator("[data-live-count]");
  const pendingKpi = dash
    .getByText("Pending verification", { exact: true })
    .first()
    .locator("xpath=ancestor::div[contains(@class,'rounded')][1]");
  await expect(pendingKpi.locator("[data-live-count]")).toHaveAttribute("data-live-count", "1");
  await expect(kpi.first()).toHaveClass(/tabular-nums/);

  await page.goto(`/institution/requests/?id=${id}`);
  const detail = page.getByTestId("request-detail");
  for (const c of ["Patient is under care", "Blood group matches", "Clinical team confirmed"])
    await detail.getByText(c).click();
  await detail.getByRole("button", { name: "Verify & broadcast" }).click();
  const dlg = page.getByRole("alertdialog", { name: `Verify ${id} and broadcast?` });
  const go = dlg.getByRole("button", { name: "Verify & broadcast" });
  // a rapid double click verifies once
  await go.dblclick();
  await expect(dlg).toBeHidden();
  const toast = page.getByRole("status").filter({ hasText: `${id} verified` });
  await expect(toast).toBeVisible();
  await expect(page.getByTestId(`queue-${id}`)).toContainText("Searching");
  // the second click never reaches the domain (which would refuse it with an error toast)
  await expect(page.getByText("Only pending requests can be verified.")).toHaveCount(0);

  // the other tab's pending indicator follows (fixed-width digits, no reload)
  await expect(pendingKpi.locator("[data-live-count]")).toHaveAttribute("data-live-count", "0");

  // confirm a donation: the dialog closes, a toast confirms and the volunteer card flips
  const d01 = detail.getByTestId("volunteer-D01");
  await expect(d01).toContainText("Accepted", { timeout: 20_000 });
  await d01.getByRole("button", { name: "Confirm donation…" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Confirm donation for #D01?" });
  await confirm.getByRole("button", { name: "Confirm donation" }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Donation #D01 confirmed" })).toBeVisible();
  await expect(d01).toContainText("Donation confirmed");
  await dash.close();
});

test("stock adjustment shows an audit summary before it is written", async ({ page }) => {
  await page.goto("/institution/inventory/");
  const row = page.getByTestId("stock-O+-red_cells");
  const before = Number(await row.getByRole("cell").nth(1).innerText());
  await row.getByRole("button", { name: "Adjust O+ red cells" }).click();
  const drawer = page.getByRole("dialog", { name: "Adjust O+ red cells" });
  await drawer.getByRole("radio", { name: "Add collected" }).click();
  await drawer.getByLabel("Reason (required)").selectOption({ label: "Collected from walk-in donor (demo)" });
  await drawer.getByRole("button", { name: "Add 1 unit" }).click();
  const review = drawer.getByTestId("adjust-review");
  await expect(review).toBeFocused();
  await expect(review).toContainText(`${before} → ${before + 1}`);
  await expect(review).toContainText("Collected from walk-in donor (demo)");
  // nothing is written until confirmed; editing drops back to the form
  const adj = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!).state.bloodAdjustments.length,
    STORE,
  );
  await drawer.getByRole("button", { name: "Edit" }).click();
  await expect(review).toBeHidden();
  await drawer.getByRole("button", { name: "Add 1 unit" }).click();
  await drawer.getByRole("button", { name: "Confirm adjustment" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("Stock updated · O+ red cells")).toBeVisible();
  await expect(row.getByRole("cell").nth(1)).toHaveText(String(before + 1));
  const after = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!).state.bloodAdjustments.length,
    STORE,
  );
  expect(after).toBe(adj + 1);
});

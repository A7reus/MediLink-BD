import { expect, test } from "@playwright/test";

test.describe("foundation smoke", () => {
  for (const portal of ["patient", "pharmacy", "institution"]) {
    test(`/${portal}/ renders from the static export (direct load)`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/${portal}/`);
      await expect(page.getByTestId(`portal-${portal}`)).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test("root redirects to the patient portal", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/patient\/$/);
  });
});

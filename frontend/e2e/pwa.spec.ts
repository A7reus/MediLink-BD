import { expect, test } from "@playwright/test";

test.describe("PWA", () => {
  test("serves a valid web app manifest with installable icons", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBeTruthy();
    const m = await res.json();
    expect(m.name).toBe("MediLink BD");
    expect(m.start_url).toBe("/patient/");
    expect(m.display).toBe("standalone");
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );
    for (const i of m.icons as { src: string }[]) expect((await request.get(i.src)).ok()).toBeTruthy();
  });

  test("links the manifest and registers the service worker; the shell works offline", async ({
    page,
    context,
  }) => {
    await page.goto("/patient/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).active, null, {
      timeout: 15_000,
    });
    await page.reload(); // now controlled by the worker; pages and assets get cached
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId("portal-patient")).toBeVisible();
    await context.setOffline(false);
  });
});

import { expect, test } from "@playwright/test";

test("opens the public site and supports direct links and refresh", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "朧月館" })).toBeVisible();
  await page.getByRole("link", { name: "關於本院" }).click();
  await expect(page).toHaveURL("/about");
  await page.reload();
  await expect(page.getByRole("heading", { name: "關於本院" })).toBeVisible();
});

test("keeps API paths in the Worker even for browser navigation", async ({ page, request }) => {
  const health = await request.get("/api/health");
  expect(health.ok()).toBe(true);
  expect(await health.json()).toEqual({ data: { status: "ok" } });

  const rejectedMethod = await request.post("/api/health");
  expect(rejectedMethod.status()).toBe(405);
  expect(rejectedMethod.headers()["allow"]).toBe("GET, HEAD");

  for (const path of ["/api", "/api/unknown"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect(response?.headers()["content-type"]).toContain("application/json");
    expect(response?.headers()["cache-control"]).toBe("no-store");
    expect(await response?.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  }
});

test("serves the navigation at a narrow viewport without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/about");

  await expect(page.getByRole("link", { name: "關於本院" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("does not return the SPA for a missing static asset request", async ({ request }) => {
  const response = await request.get("/assets/missing.js");
  expect(response.status()).toBe(404);
  expect(response.headers()["content-type"]).not.toContain("text/html");

  const nonNavigation = await request.get("/about");
  expect(nonNavigation.status()).toBe(404);
});

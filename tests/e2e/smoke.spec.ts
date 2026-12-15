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

  await page.getByRole("button", { name: "選單", exact: true }).click();
  await expect(page.getByRole("link", { name: "關於本院" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("mobile scroll selects a staff member and closes", async ({ page }) => {
  await page.route('**/api/public/staff',r=>r.fulfill({json:{data:{SERVER:[{id:'synthetic-picker',characterName:'合成選人角色',nickname:'合成選人店員',position:'SERVER',introduction:'',keywords:[],services:[],rpLevels:[],avatarId:null,photoIds:[]}]}}}));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/staff");
  const toggle = page.getByRole("button", { name: "選擇店員", exact: true });
  await toggle.click();
  await page.getByRole("button", { name: "合成選人店員" }).click();
  await expect(page.getByRole("heading", { name: "合成選人店員" })).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("does not return the SPA for a missing static asset request", async ({ request }) => {
  const response = await request.get("/assets/missing.js");
  expect(response.status()).toBe(404);
  expect(response.headers()["content-type"]).not.toContain("text/html");

  const nonNavigation = await request.get("/about");
  expect(nonNavigation.status()).toBe(404);
});

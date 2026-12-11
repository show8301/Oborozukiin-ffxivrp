import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function login(page: Page, username = "e2e-admin", password = "SyntheticAdmin1!") {
  await page.goto("/login");
  await page.getByLabel("帳號", { exact: true }).fill(username);
  await page.getByLabel("密碼", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登入", exact: true }).click();
}
async function acceptDialogs(page: Page) { page.on("dialog", (dialog) => dialog.accept()); }
const names = ["店員管理", "帳號與權限管理", "菜單管理", "消費紀錄管理", "營業規劃管理", "薪資管理"];

test("admin navigation supports desktop, mobile, keyboard, deep links and disabled modules", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL("/admin/users");
  const nav = page.getByRole("navigation", { name: "管理功能" });
  for (const name of names.slice(0, 2)) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  const create = page.getByRole("heading", { name: "建立帳號", exact: true }).locator("..");
  await create.getByLabel("帳號", { exact: true }).fill("E2E-ADMIN");
  await create.getByLabel(/暫時密碼/).fill("SyntheticDuplicate1!");
  await create.getByRole("button", { name: "建立帳號", exact: true }).click();
  await expect(create.getByRole("alert")).toContainText("資料已變動或已存在");
  await expect(create.getByLabel("帳號", { exact: true })).toHaveValue("E2E-ADMIN");
  await expect(create.getByLabel(/暫時密碼/)).toHaveValue("");
  const requests: string[] = [];
  page.on("request", (request) => { if (/\/api\/(?:admin\/)?(?:menu|orders|schedules|payroll)/.test(request.url())) requests.push(request.url()); });
  for (const name of names.slice(2)) {
    const button = nav.getByRole("button", { name: name + " 開發中" });
    await expect(button).toBeDisabled();
    await button.evaluate((node: HTMLButtonElement) => node.click());
  }
  expect(requests).toEqual([]);
  await expect(page).toHaveURL("/admin/users");
  await nav.getByRole("link", { name: "店員管理", exact: true }).click();
  await expect(nav.getByRole("link", { name: "店員管理", exact: true })).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(page.getByRole("heading", { name: "店員管理", exact: true })).toBeVisible();
  await expect(page.getByText("目前沒有店員資料，請先新增。", { exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/admin-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = page.getByRole("button", { name: "後台選單", exact: true });
  await expect(nav).toBeHidden();
  await toggle.focus(); await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.screenshot({ path: "test-results/admin-mobile.png", fullPage: true });
  const accounts = nav.getByRole("link", { name: "帳號與權限管理", exact: true });
  await accounts.focus(); await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter"); await accounts.focus(); await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/admin/users");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("main")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("creates staff/account, requires password change, updates self, resets, disables and restores original identity", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await acceptDialogs(page); await login(page);
  await page.goto("/admin/staff");
  const create = page.getByRole("heading", { name: "新增店員", exact: true }).locator("..");
  await create.getByLabel("角色名稱", { exact: true }).fill("合成角色");
  await create.getByLabel("店內暱稱", { exact: true }).fill("合成店員");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let submissions = 0;
  await page.route("**/api/admin/staff", async (route) => {
    if (route.request().method() === "POST") { submissions++; await gate; }
    await route.continue();
  });
  await create.getByRole("button", { name: "建立店員", exact: true }).click();
  const sending = create.getByRole("button", { name: "處理中…", exact: true });
  await expect(sending).toBeDisabled();
  await sending.evaluate((node: HTMLButtonElement) => node.click());
  release();
  const editor = page.getByRole("heading", { name: "編輯店員：合成店員", exact: true }).locator("..");
  await expect(editor).toBeVisible();
  expect(submissions).toBe(1);
  await page.unroute("**/api/admin/staff");
  await editor.getByLabel("公開資料", { exact: true }).check();
  await editor.getByRole("button", { name: "儲存", exact: true }).click();
  await page.goto("/admin/users");
  const accountCreate = page.getByRole("heading", { name: "建立帳號", exact: true }).locator("..");
  await accountCreate.getByLabel("帳號", { exact: true }).fill("e2e-worker");
  await accountCreate.getByLabel(/暫時密碼/).fill("SyntheticInitial1!");
  await accountCreate.getByLabel("首次綁定本人").selectOption({ label: "合成角色 · 合成店員" });
  await accountCreate.getByRole("button", { name: "建立帳號", exact: true }).click();
  await expect(page.getByRole("button", { name: "管理 e2e-worker", exact: true })).toBeVisible();
  const context = await browser.newContext(); const worker = await context.newPage();
  await login(worker, "e2e-worker", "SyntheticInitial1!");
  await expect(worker).toHaveURL("/change-password");
  await worker.goto("/admin/users");
  await expect(worker).toHaveURL("/change-password");
  await worker.getByLabel("目前密碼").fill("SyntheticInitial1!");
  await worker.getByLabel(/新密碼/).fill("SyntheticChanged1!");
  await worker.getByRole("button", { name: "儲存並重新登入" }).click();
  await expect(worker).toHaveURL("/login");
  await login(worker, "e2e-worker", "SyntheticChanged1!");
  await expect(worker).toHaveURL("/staff-portal");
  await worker.getByLabel("個人介紹", { exact: true }).fill("本機合成介紹");
  await worker.getByRole("button", { name: "儲存個人資料" }).click();
  await expect(worker.getByRole("status")).toContainText("個人資料已更新");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=", "base64");
  await worker.getByLabel("上傳形象照", { exact: true }).setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
  await expect(worker.getByAltText("目前的形象照")).toBeVisible();
  const assetUrl = await worker.getByAltText("目前的形象照").getAttribute("src");
  expect((await page.request.get(assetUrl!)).status()).toBe(200);
  await worker.goto("/admin/staff"); await expect(worker.getByRole("heading", { name: "沒有操作權限" })).toBeVisible();
  await page.getByRole("button", { name: "管理 e2e-worker", exact: true }).click();
  let manage = page.getByRole("heading", { name: "管理帳號：e2e-worker", exact: true }).locator("..");
  await manage.getByLabel(/暫時密碼/).fill("SyntheticReset1!");
  await manage.getByRole("button", { name: "重設密碼", exact: true }).click();
  await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
  await worker.goto("/staff-portal"); await expect(worker).toHaveURL("/login");
  await page.goto("/admin/staff");
  await page.getByRole("button", { name: "編輯 合成店員", exact: true }).click();
  await page.getByRole("combobox", { name: "在職狀態", exact: true }).selectOption("DEPARTED");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "在職狀態", exact: true })).toHaveValue("DEPARTED");
  await expect(page.getByRole("status")).toContainText("操作已完成");
  expect((await page.request.get(assetUrl!)).status()).toBe(404);
  await page.getByRole("combobox", { name: "在職狀態", exact: true }).selectOption("ACTIVE");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("操作已完成");
  await page.goto("/admin/users"); await page.getByRole("button", { name: "管理 e2e-worker", exact: true }).click();
  manage = page.getByRole("heading", { name: "管理帳號：e2e-worker", exact: true }).locator("..");
  await manage.getByLabel("啟用帳號", { exact: true }).check();
  await manage.getByLabel(/暫時密碼/).first().fill("SyntheticReturn1!");
  await manage.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
  await login(worker, "e2e-worker", "SyntheticReset1!"); await expect(worker.getByRole("alert")).toContainText("帳號或密碼不正確");
  await login(worker, "e2e-worker", "SyntheticReturn1!"); await expect(worker).toHaveURL("/change-password");
  // Admin standalone disable remains a separate operation from departure.
  await page.getByRole("button", { name: "管理 e2e-worker", exact: true }).click();
  await manage.getByLabel("啟用帳號", { exact: true }).uncheck();
  await manage.getByRole("button", { name: "儲存", exact: true }).click();
  await worker.goto("/staff-portal"); await expect(worker).toHaveURL("/login");
  await context.close();
});

test("redirects anonymous direct admin navigation to login", async ({ page }) => {
  await page.goto("/admin/users"); await expect(page).toHaveURL("/login");
  await expect(page.getByRole("status")).toContainText("登入已失效");
});

test("removes admin access on the next request and handles an expired-session response", async ({ page, browser }) => {
  await login(page);
  await expect(page).toHaveURL("/admin/users");
  const origin = "http://127.0.0.1:4173";
  const made = await page.request.post("/api/admin/users", { headers: { Origin: origin }, data: {
    username: "e2e-roles", password: "SyntheticRole1!", roles: ["ADMIN"],
  } });
  expect(made.status()).toBe(201);
  const { data: { id } } = await made.json() as { data: { id: string } };
  const context = await browser.newContext(); const actor = await context.newPage();
  await login(actor, "e2e-roles", "SyntheticRole1!");
  await expect(actor).toHaveURL("/change-password");
  await actor.getByLabel("目前密碼").fill("SyntheticRole1!");
  await actor.getByLabel(/新密碼/).fill("SyntheticRole2!");
  await actor.getByRole("button", { name: "儲存並重新登入" }).click();
  await expect(actor).toHaveURL("/login");
  await login(actor, "e2e-roles", "SyntheticRole2!"); await expect(actor).toHaveURL("/admin/users");
  expect((await page.request.patch("/api/admin/users/" + id, { headers: { Origin: origin }, data: { roles: ["STAFF"] } })).status()).toBe(204);
  expect((await actor.request.get("/api/admin/users")).status()).toBe(403);
  await actor.reload(); await expect(actor.getByRole("heading", { name: "沒有操作權限" })).toBeVisible();
  // Client handling of server expiry; exact database expiry is tested against findActor separately.
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "請先登入" } }) }));
  await page.reload(); await expect(page).toHaveURL("/login");
  await expect(page.getByRole("status")).toContainText("登入已失效");
  await context.close();
});

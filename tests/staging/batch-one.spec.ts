import { test, expect } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";

const root = ".wrangler/auth-profile/";
const origin = "https://dev.oborozuki-in.net";
const state = JSON.parse(await readFile(root + "state.json", "utf8")) as { token: string; expires: number; run: string };
const evidence: { operation: string; status: number; profile: unknown }[] = [];
const checks: string[] = [];

test("Staging real first-batch pages: account lifecycle, self text, RBAC, HTTPS cookie and responsive navigation", async ({ browser }) => {
  expect(state.expires).toBeGreaterThan(Date.now() + 20 * 60_000);
  const contexts: BrowserContext[] = [];
  async function context() {
    const ctx = await browser.newContext({ baseURL: origin, extraHTTPHeaders: { Authorization: "Bearer " + state.token } });
    contexts.push(ctx);
    await ctx.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    ctx.on("response", response => {
      if (new URL(response.url()).pathname.startsWith("/api/")) evidence.push({
        operation: response.request().method() + " " + new URL(response.url()).pathname.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, ":id"),
        status: response.status(), profile: JSON.parse(response.headers()["x-validation-profile"] ?? "null"),
      });
    });
    return ctx;
  }
  async function signin(page: Page, name: string, password: string) {
    await page.goto("/login");
    await page.getByLabel("帳號", { exact: true }).fill(name);
    await page.getByLabel("密碼", { exact: true }).fill(password);
    await page.getByRole("button", { name: "登入", exact: true }).click();
  }
  async function change(page: Page, from: string, to: string) {
    await expect(page).toHaveURL(origin + "/change-password");
    await page.getByLabel("目前密碼").fill(from);
    await page.getByLabel(/新密碼/).fill(to);
    await page.getByRole("button", { name: "儲存並重新登入" }).click();
    await expect(page).toHaveURL(origin + "/login");
  }
  try {
    const adminContext = await context(), admin = await adminContext.newPage();
    admin.on("dialog", d => d.accept());
    await admin.goto("/admin/users"); await expect(admin).toHaveURL(origin + "/login");
    checks.push("anonymous deep link redirects");
    await signin(admin, state.run + "-admin", "Synthetic1!");
    await expect(admin).toHaveURL(origin + "/admin/users");
    const cookies = await adminContext.cookies(origin);
    const cookie = cookies.find(c => c.name === "__Host-oborozuki_session");
    expect(cookie).toMatchObject({ secure: true, httpOnly: true, sameSite: "Lax", path: "/", domain: "dev.oborozuki-in.net" });
    expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(86300);
    expect(cookie!.expires - Date.now() / 1000).toBeLessThanOrEqual(86401);
    expect(await admin.evaluate(() => document.cookie)).not.toContain("oborozuki_session");
    checks.push("HTTPS host-only Secure HttpOnly SameSite=Lax Path=/ fixed 24h cookie");
    const nav = admin.getByRole("navigation", { name: "管理功能" });
    for (const name of ["菜單管理", "消費紀錄管理", "營業規劃管理", "薪資管理"]) await expect(nav.getByRole("button", { name: name + " 開發中" })).toBeDisabled();
    await nav.getByRole("link", { name: "店員管理", exact: true }).click();
    await expect(nav.getByRole("link", { name: "店員管理", exact: true })).toHaveAttribute("aria-current", "page");
    await admin.reload(); await expect(admin.getByRole("heading", { name: "店員管理", exact: true })).toBeVisible();
    await admin.screenshot({ path: root + "admin-desktop.png", fullPage: true });
    await admin.setViewportSize({ width: 390, height: 844 });
    const toggle = admin.getByRole("button", { name: "後台選單", exact: true });
    await expect(nav).toBeHidden(); await toggle.focus(); await admin.keyboard.press("Enter");
    await expect(nav).toBeVisible(); await nav.getByRole("link", { name: "帳號與權限管理", exact: true }).focus();
    await admin.keyboard.press("Escape"); await expect(toggle).toBeFocused();
    await admin.keyboard.press("Enter"); await nav.getByRole("link", { name: "帳號與權限管理", exact: true }).click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false"); await expect(admin.getByRole("main")).toBeFocused();
    expect(await admin.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await admin.screenshot({ path: root + "admin-mobile.png", fullPage: true });
    checks.push("desktop/sidebar selection and reload; 390px mobile menu/keyboard/Escape/focus, no overflow");
    await admin.setViewportSize({ width: 1280, height: 900 });
    await admin.goto("/admin/staff");
    const name = state.run + "-web";
    const create = admin.getByRole("heading", { name: "新增店員", exact: true }).locator("..");
    await create.getByLabel("角色名稱", { exact: true }).fill(name);
    await create.getByLabel("店內暱稱", { exact: true }).fill(name);
    const madeResponse = admin.waitForResponse(r => new URL(r.url()).pathname === "/api/admin/staff" && r.request().method() === "POST");
    await create.getByRole("button", { name: "建立店員", exact: true }).click();
    const made = await madeResponse; expect(made.status()).toBe(201);
    const profileId = (await made.json()).data.id as string;
    await writeFile(root + "web-profile.json", JSON.stringify({ id: profileId, name }), { mode: 0o600 });
    const editor = admin.getByRole("heading", { name: "編輯店員：" + name, exact: true }).locator("..");
    await editor.getByLabel("公開資料", { exact: true }).check();
    await editor.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(editor.getByRole("status")).toContainText("操作已完成");
    await admin.goto("/admin/users");
    const account = admin.getByRole("heading", { name: "建立帳號", exact: true }).locator("..");
    await account.getByLabel("帳號", { exact: true }).fill(name);
    await account.getByLabel(/暫時密碼/).fill("SyntheticWeb1!");
    await account.getByLabel("首次綁定本人").selectOption({ label: name + " · " + name });
    await account.getByRole("button", { name: "建立帳號", exact: true }).click();
    await expect(admin.getByRole("button", { name: "管理 " + name, exact: true })).toBeVisible();
    const workerContext = await context(), worker = await workerContext.newPage();
    await signin(worker, name, "SyntheticWeb1!"); await expect(worker).toHaveURL(origin + "/change-password");
    await worker.goto("/staff-portal"); await expect(worker).toHaveURL(origin + "/change-password");
    await change(worker, "SyntheticWeb1!", "SyntheticWeb2!");
    await signin(worker, name, "SyntheticWeb2!"); await expect(worker).toHaveURL(origin + "/staff-portal");
    await worker.getByLabel("個人介紹", { exact: true }).fill("Staging 合成文字驗收");
    await worker.getByRole("button", { name: "儲存個人資料" }).click();
    await expect(worker.getByRole("status")).toContainText("個人資料已更新");
    await worker.reload(); await expect(worker.getByRole("textbox", { name: "個人介紹", exact: true })).toHaveValue("Staging 合成文字驗收");
    const visitorContext = await context(), visitor = await visitorContext.newPage();
    await visitor.goto("/staff/" + profileId); await expect(visitor.getByText("Staging 合成文字驗收", { exact: true })).toBeVisible();
    await worker.goto("/admin/users"); await expect(worker.getByRole("heading", { name: "沒有操作權限" })).toBeVisible();
    checks.push("UI creates staff/account; forced change, self text save/reload/public detail; STAFF denied admin");
    await admin.getByRole("button", { name: "管理 " + name, exact: true }).click();
    let manage = admin.getByRole("heading", { name: "管理帳號：" + name, exact: true }).locator("..");
    await manage.getByLabel(/暫時密碼/).fill("SyntheticReset1!");
    await manage.getByRole("button", { name: "重設密碼", exact: true }).click();
    await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
    await worker.goto("/staff-portal"); await expect(worker).toHaveURL(origin + "/login");
    await signin(worker, name, "SyntheticReset1!"); await change(worker, "SyntheticReset1!", "SyntheticWeb3!");
    await signin(worker, name, "SyntheticWeb3!"); await expect(worker).toHaveURL(origin + "/staff-portal");
    await admin.goto("/admin/staff"); await admin.getByRole("button", { name: "編輯 " + name, exact: true }).click();
    await admin.getByLabel("在職狀態", { exact: true }).selectOption("DEPARTED");
    await admin.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(admin.getByRole("status")).toContainText("操作已完成");
    await worker.reload(); await expect(worker).toHaveURL(origin + "/login");
    expect((await visitor.request.get("/api/public/staff/" + profileId)).status()).toBe(404);
    await admin.getByLabel("在職狀態", { exact: true }).selectOption("ACTIVE"); await admin.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(admin.getByRole("status")).toContainText("操作已完成");
    await admin.goto("/admin/users"); await admin.getByRole("button", { name: "管理 " + name, exact: true }).click();
    manage = admin.getByRole("heading", { name: "管理帳號：" + name, exact: true }).locator("..");
    await manage.getByLabel("啟用帳號", { exact: true }).check(); await manage.getByLabel(/暫時密碼/).first().fill("SyntheticReturn1!");
    await manage.getByRole("button", { name: "儲存", exact: true }).click(); await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
    await signin(worker, name, "SyntheticWeb3!"); await expect(worker.getByRole("alert")).toContainText("帳號或密碼不正確");
    await signin(worker, name, "SyntheticReturn1!"); await change(worker, "SyntheticReturn1!", "SyntheticWeb4!");
    await signin(worker, name, "SyntheticWeb4!"); await expect(worker).toHaveURL(origin + "/staff-portal");
    checks.push("UI reset revokes session; departure hides public data and revokes; return preserves identity and forces new password");
    await manage.getByLabel("管理員 ADMIN", { exact: true }).check(); await manage.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
    await worker.goto("/admin/users"); await expect(worker.getByRole("heading", { name: "帳號與權限管理", exact: true })).toBeVisible();
    await manage.getByLabel("管理員 ADMIN", { exact: true }).uncheck(); await manage.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
    await worker.reload(); await expect(worker.getByRole("heading", { name: "沒有操作權限" })).toBeVisible();
    await manage.getByLabel("啟用帳號", { exact: true }).uncheck(); await manage.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(manage.getByText("操作已完成。", { exact: true })).toBeVisible();
    await worker.goto("/staff-portal"); await expect(worker).toHaveURL(origin + "/login");
    checks.push("UI role add/remove takes effect next request; separate account disable revokes");
    expect(evidence.filter(r => /(?:PUT|POST) .*\/(?:avatar|photos)/.test(r.operation))).toHaveLength(0);
    checks.push("no image writes; physical mobile and image acceptance excluded");
  } finally {
    await writeFile(root + "web-evidence.json", JSON.stringify({ run: state.run, checks, evidence }, null, 2), { mode: 0o600 });
    await Promise.all(contexts.map(ctx => ctx.close()));
  }
});

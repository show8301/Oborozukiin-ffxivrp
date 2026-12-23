import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";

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
  for (const name of names.filter(name => !["薪資管理"].includes(name))) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  const create = page.getByRole("heading", { name: "建立帳號", exact: true }).locator("..");
  await create.getByLabel("帳號", { exact: true }).fill("E2E-ADMIN");
  await create.getByLabel(/暫時密碼/).fill("SyntheticDuplicate1!");
  await create.getByRole("button", { name: "建立帳號", exact: true }).click();
  await expect(create.getByRole("alert")).toContainText("資料已變動或已存在");
  await expect(create.getByLabel("帳號", { exact: true })).toHaveValue("E2E-ADMIN");
  await expect(create.getByLabel(/暫時密碼/)).toHaveValue("");
  const requests: string[] = [];
  page.on("request", (request) => { if (/\/api\/(?:admin\/)?(?:menu|orders|schedules|payroll)/.test(request.url())) requests.push(request.url()); });
  // An unbound ADMIN does not acquire payroll privileges from ADMIN alone.
  await expect(nav.getByRole("link", { name: /薪資/ })).toHaveCount(0);
  await expect(nav.getByRole("button", { name: "薪資管理 開發中" })).toHaveCount(0);
  expect(requests).toEqual([]);
  await expect(page).toHaveURL("/admin/users");
  await nav.getByRole("link", { name: "店員管理", exact: true }).click();
  await expect(nav.getByRole("link", { name: "店員管理", exact: true })).toHaveAttribute("aria-current", "page");
  await page.reload();
  await expect(page.getByRole("heading", { name: "店員管理", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "新增店員", exact: true })).toBeVisible();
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
  await worker.getByLabel(/^新密碼/).fill("SyntheticChanged1!");
  await worker.getByLabel("確認密碼", { exact: true }).fill("SyntheticChanged1!");
  await worker.getByRole("button", { name: "儲存並重新登入" }).click();
  await expect(worker).toHaveURL("/login");
  await login(worker, "e2e-worker", "SyntheticChanged1!");
  await expect(worker).toHaveURL("/staff-portal");
  await worker.getByLabel("個人介紹", { exact: true }).fill("本機合成介紹");
  await worker.getByRole("button", { name: "儲存個人資料" }).click();
  await expect(worker.getByRole("status")).toContainText("個人資料已更新");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=", "base64");
  const uploads: { type: string | undefined }[] = [];
  worker.on("request", (request) => {
    if (request.method() === "PUT" && request.url().includes("/api/staff-portal/avatar")) {
      uploads.push({ type: request.headers()["content-type"] });
    }
  });
  await worker.getByLabel("選擇形象照", { exact: true }).setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });await worker.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  await expect(worker.getByAltText("待儲存形象照")).toBeVisible();
  expect(uploads).toHaveLength(0);
  await worker.getByRole("button", {name:"儲存圖片",exact:true}).click();
  await expect(worker.getByAltText("目前的形象照")).toBeVisible();
  expect(uploads).toHaveLength(1);
  expect(uploads[0]?.type).toBe("image/webp");
  // A broken encoder must not silently upload the original source.
  await worker.evaluate(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await worker.getByLabel("選擇形象照", { exact: true }).setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
  await expect(worker.getByRole("alert")).toContainText("無法建立圖片預覽");
  expect(uploads).toHaveLength(1);
  await worker.reload();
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
  await actor.getByLabel(/^新密碼/).fill("SyntheticRole2!");
  await actor.getByLabel("確認密碼", { exact: true }).fill("SyntheticRole2!");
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

const origin="http://127.0.0.1:4173";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=","base64");
const file={name:"synthetic.png",mimeType:"image/png",buffer:png};
async function signin(page:Page,username:string,password:string){
  expect((await page.request.post("/api/auth/login",{headers:{Origin:origin},data:{username,password}})).status()).toBe(200);
}
test("keeps selection local, discards stale encodes, caps pending photos and retries partial/lost responses",async({page,browser})=>{
  test.setTimeout(60000);
  await page.goto("/login");await signin(page,"e2e-admin","SyntheticAdmin1!");
  const made=await page.request.post("/api/admin/staff",{headers:{Origin:origin},data:{characterName:"圖片佇列",nickname:"圖片佇列",position:"SERVER"}});
  expect(made.status()).toBe(201);const {data:{id}}=await made.json() as {data:{id:string}};
  expect((await page.request.post("/api/admin/users",{headers:{Origin:origin},data:{username:"e2e-queue",password:"Synthetic1!",roles:["STAFF"],staffId:id}})).status()).toBe(201);
  const context=await browser.newContext({viewport:{width:390,height:844}}),worker=await context.newPage();
  await worker.addInitScript(()=>{
    const w=window as Window & {imageURLs?:Set<string>};w.imageURLs=new Set();
    const create=URL.createObjectURL,revoke=URL.revokeObjectURL;
    URL.createObjectURL=(object)=>{const url=create(object);w.imageURLs!.add(url);return url;};
    URL.revokeObjectURL=(url)=>{w.imageURLs!.delete(url);revoke(url);};
  });
  await worker.goto("/login");await signin(worker,"e2e-queue","Synthetic1!");
  expect((await worker.request.post("/api/auth/change-password",{headers:{Origin:origin},data:{currentPassword:"Synthetic1!",newPassword:"Synthetic2!"}})).status()).toBe(204);
  await signin(worker,"e2e-queue","Synthetic2!");await worker.goto("/staff-portal");
  await worker.getByLabel("個人介紹",{exact:true}).fill("尚未儲存的文字仍保留");
  const uploads:{url:string;key:string|undefined}[]=[];
  worker.on("request",r=>{if(["POST","PUT"].includes(r.method())&&/\/api\/staff-portal\/(avatar|photos)/.test(r.url()))uploads.push({url:r.url(),key:r.headers()["idempotency-key"]});});
  await worker.evaluate(()=>{
    const original=HTMLCanvasElement.prototype.toBlob;let first=true;
    HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){
      if(first){first=false;original.call(this,blob=>{(window as Window & {releaseImage?:()=>void}).releaseImage=()=>callback(blob);},type,quality);}
      else original.call(this,callback,type,quality);
    };
  });
  const avatar=worker.getByLabel("選擇形象照",{exact:true});
  await avatar.setInputFiles(file);
  await expect.poll(()=>worker.evaluate(()=>!!(window as Window & {releaseImage?:()=>void}).releaseImage)).toBe(true);
  await expect(worker.getByRole("button",{name:"儲存圖片",exact:true})).toBeDisabled();
  await avatar.setInputFiles({...file,name:"newer.png"});await worker.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  await expect(worker.getByAltText("待儲存形象照")).toBeVisible();
  await worker.evaluate(()=>(window as Window & {releaseImage?:()=>void}).releaseImage?.());
  await expect(worker.getByAltText("待儲存形象照")).toHaveCount(1);
  expect(uploads).toHaveLength(0);
  await worker.getByRole("button",{name:"取消選圖",exact:true}).click();
  expect(await worker.evaluate(()=>(window as Window & {imageURLs?:Set<string>}).imageURLs?.size)).toBe(0);
  const photo=worker.getByLabel(/^新增相簿照片/);
  for(let i=0;i<5;i++){
    await photo.setInputFiles({...file,name:`pending-${i}.png`});await worker.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
    await expect(worker.getByAltText(/^待儲存相簿照片/)).toHaveCount(i+1);
  }
  await expect(photo).toBeDisabled();expect(uploads).toHaveLength(0);
  await worker.getByRole("button",{name:"取消選圖",exact:true}).click();
  await expect(worker.getByAltText(/^待儲存/)).toHaveCount(0);
  let attempts=0;
  await worker.route("**/api/staff-portal/photos",async route=>{
    attempts++;
    if(attempts===2)await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:{code:"SERVICE_UNAVAILABLE",message:"synthetic unavailable"}})});
    else await route.continue();
  });
  for(let i=0;i<2;i++){
    await photo.setInputFiles(file);await worker.getByRole('button',{name:'完成圖片編輯',exact:true}).click();await expect(worker.getByAltText(/^待儲存相簿照片/)).toHaveCount(i+1);
  }
  await worker.getByRole("button",{name:"儲存圖片",exact:true}).click();
  await expect(worker.getByRole("alert")).toContainText("已儲存 1 張");
  await expect(worker.getByAltText(/^待儲存相簿照片/)).toHaveCount(1);
  await expect(worker.getByLabel("個人介紹",{exact:true})).toHaveValue("尚未儲存的文字仍保留");
  await worker.getByRole("button",{name:"儲存圖片",exact:true}).click();
  await expect(worker.getByAltText(/^待儲存相簿照片/)).toHaveCount(0);
  expect(uploads[1]?.key).toBe(uploads[2]?.key);
  const {data:profile}=await (await worker.request.get("/api/staff-portal/profile")).json() as {data:{photoIds:string[];avatarId:string|null}};
  expect(profile.photoIds).toHaveLength(2);
  // The first avatar reaches R2, but its response is lost. Retrying uses the same key.
  let lost=true;
  await worker.route("**/api/staff-portal/avatar",async route=>{
    if(lost){lost=false;await route.fetch();await route.abort("failed");}else await route.continue();
  });
  await avatar.setInputFiles(file);await worker.getByRole('button',{name:'完成圖片編輯',exact:true}).click();await expect(worker.getByAltText("待儲存形象照")).toBeVisible();
  await worker.getByRole("button",{name:"儲存圖片",exact:true}).click();
  await expect(worker.getByRole("alert")).toContainText("待確認或儲存");
  const before=await (await worker.request.get("/api/staff-portal/profile")).json() as {data:{avatarId:string}};
  await worker.getByRole("button",{name:"儲存圖片",exact:true}).click();
  await expect(worker.getByAltText("待儲存形象照")).toHaveCount(0);
  const after=await (await worker.request.get("/api/staff-portal/profile")).json() as {data:{avatarId:string}};
  expect(after.data.avatarId).toBe(before.data.avatarId);
  expect(uploads[3]?.key).toBe(uploads[4]?.key);
  await avatar.setInputFiles(file);await worker.getByRole('button',{name:'完成圖片編輯',exact:true}).click();await expect(worker.getByAltText("待儲存形象照")).toBeVisible();
  const count=uploads.length;
  await worker.goto("/about");
  expect(uploads).toHaveLength(count);
  expect(await worker.evaluate(()=>(window as Window & {imageURLs?:Set<string>}).imageURLs?.size)).toBe(0);
  await context.close();
});

const profilePath = "/api/staff-portal/profile";
const introduction = "本機合成介紹：儲存後重新整理\n第二行文字";

// Real local Worker/D1 requests; use the existing isolated E2E server and KDF policy.
async function prepareSelfText(page: Page) {
  const request = page.request;
  await page.context().setExtraHTTPHeaders({ Origin: "http://127.0.0.1:4173" });
  const login = await request.post("/api/auth/login", {
    data: { username: "e2e-admin", password: "SyntheticAdmin1!" },
  });
  expect(login.status()).toBe(200);
  const name = "text-" + crypto.randomUUID();
  const made = await request.post("/api/admin/staff", {
    data: { characterName: name, nickname: name, position: "SERVER" },
  });
  expect(made.status()).toBe(201);
  const { data: { id } } = await made.json() as { data: { id: string } };
  expect((await request.post("/api/admin/users", {
    data: { username: name, password: "SyntheticText1!", roles: ["STAFF"], staffId: id },
  })).status()).toBe(201);
  expect((await request.post("/api/auth/logout")).status()).toBe(204);
  expect((await request.post("/api/auth/login", {
    data: { username: name, password: "SyntheticText1!" },
  })).status()).toBe(200);
  expect((await request.post("/api/auth/change-password", {
    data: { currentPassword: "SyntheticText1!", newPassword: "SyntheticText2!" },
  })).status()).toBe(204);
  expect((await request.post("/api/auth/login", {
    data: { username: name, password: "SyntheticText2!" },
  })).status()).toBe(200);
  await page.goto("/staff-portal");
  await page.getByLabel("個人介紹", { exact: true }).fill(introduction);
  const patched = page.waitForResponse(r => new URL(r.url()).pathname === profilePath && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "儲存個人資料" }).click();
  const response = await patched;
  expect(response.status()).toBe(200);
  expect((await response.json()).data.introduction).toBe(introduction);
  await expect(page.getByRole("status")).toContainText("個人資料已更新");
  const reread = await request.get(profilePath);
  expect(reread.status()).toBe(200);
  expect((await reread.json()).data.introduction).toBe(introduction);
}

test("self text persists through PATCH, independent GET and three real reloads with the original 5s assertion", async ({ page }, info) => {
  await prepareSelfText(page);
  const samples = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    const start = Date.now();
    const read = page.waitForResponse(r => new URL(r.url()).pathname === profilePath && r.request().method() === "GET");
    await page.reload();
    // Accessible name excludes the textarea contents; exact label text does not.
    await expect(page.getByRole("textbox", { name: "個人介紹", exact: true })).toHaveValue(introduction, { timeout: 5000 });
    const response = await read;
    expect(response.status()).toBe(200);
    expect((await response.json()).data.introduction).toBe(introduction);
    samples.push({ attempt, reloadToAssertionMs: Date.now() - start, status: response.status(),
      exactLabelMatches: await page.getByLabel("個人介紹", { exact: true }).count(),
      textboxMatches: await page.getByRole("textbox", { name: "個人介紹", exact: true }).count(),
      labelText: await page.locator("label").filter({ has: page.locator("textarea[name=introduction]") }).textContent(),
    });
  }
  const path = info.outputPath("local-reload-timing.json");
  await writeFile(path, JSON.stringify(samples, null, 2));
  await info.attach("local-reload-timing", { path, contentType: "application/json" });
});

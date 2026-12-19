import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test('built static assets, SPA navigation and API errors carry the security policy', async ({ request, page }) => {
  const root = await request.get('/');
  const script = (await root.text()).match(/src="(\/assets\/[^"]+\.js)"/)![1]!;
  for (const [path, status] of [['/',200],['/login',200],[script,200],['/design/loading-wagasa.webp',200],['/api/health',200],['/api/missing',404]] as const) {
    // SPA fallback deliberately distinguishes real navigation from an API client's GET.
    const response = path === '/login' ? (await page.goto(path))! : await request.get(path);
    expect(response.status(), path).toBe(status);
    const headers = response.headers();
    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy'], path).toContain("'wasm-unsafe-eval'");
    expect(headers['content-security-policy'], path).not.toContain("'unsafe-eval'");
    expect(headers['x-frame-options'], path).toBe('DENY');
    expect(headers['referrer-policy'], path).toBe('no-referrer');
    expect(headers['x-content-type-options'], path).toBe('nosniff');
    if (path.startsWith('/api/')) expect(headers['cache-control']).toBe('no-store');
  }
});

async function openItem(page: Page, origin: string) {
  await page.goto('/login');
  await page.getByLabel('帳號', { exact: true }).fill('e2e-admin');
  await page.getByLabel('密碼', { exact: true }).fill('SyntheticAdmin1!');
  await page.getByRole('button', { name: '登入', exact: true }).click();
  await expect(page).not.toHaveURL(/login/);
  const id = crypto.randomUUID();
  const result = await page.request.post('/api/admin/menu/items', { headers: { Origin: origin }, data: {
    id, categoryId: '00000000-0000-4000-8000-000000000002', name: '合成編碼驗證', price: 0, unitLabel: '份',
    isAppointment: false, isActive: true, isPublic: true, sortOrder: 0, description: '', gameItemName: '',
    internalNote: '', isLimited: false, isRecommended: false,
  } });
  expect(result.status()).toBe(201);
  await page.goto('/admin/menu?item=' + id);
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 240;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#713e4b'; context.fillRect(0,0,160,240);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  return { id, file: { name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from(png,'base64') } };
}

test('native encoder stays lazy; saved WebP is accepted by backend and reloads', async ({ page, baseURL }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  let codecs = 0;
  page.on('request', request => { if (request.url().endsWith('.wasm')) codecs++; });
  const { id, file } = await openItem(page, baseURL!);
  expect(codecs).toBe(0);
  const native = await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    return (await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,'image/webp')))?.type === 'image/webp';
  });
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('選擇商品圖片', { exact: true }).setInputFiles(file);await page.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  await expect(dialog.getByAltText('待儲存商品圖片')).toBeVisible();
  expect(codecs).toBe(native ? 0 : 1);
  await dialog.getByRole('button', { name: '儲存商品', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto('/admin/menu?item=' + id);
  await expect(dialog.getByAltText('目前商品圖片')).toBeVisible();
  expect(errors).toEqual([]);
});

test('unsupported Canvas uses local WASM; explicit save, cancel and failure preserve old image', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(callback,type,quality) {
      return native.call(this, callback, type === 'image/webp' ? 'image/png' : type, quality);
    };
  });
  let writes = 0; const codecOrigins: string[] = []; const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.url().endsWith('/image') && request.method() === 'PUT') writes++;
    if (request.url().endsWith('.wasm')) codecOrigins.push(new URL(request.url()).origin);
  });
  const { id,file } = await openItem(page, baseURL!);
  const dialog = page.getByRole('dialog'), select = dialog.getByLabel('選擇商品圖片', { exact: true });
  await select.setInputFiles(file);await page.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  await expect(dialog.getByAltText('待儲存商品圖片')).toBeVisible();
  expect(writes).toBe(0); expect(codecOrigins).toEqual([baseURL]);
  await dialog.getByRole('button', { name: '儲存商品', exact: true }).click();
  await expect(dialog).toHaveCount(0); expect(writes).toBe(1);
  const read = async () => ((await (await page.request.get('/api/admin/menu')).json()).data.items as { id: string; imageId: string }[]).find(item => item.id === id)!;
  const old = await read(); expect(old.imageId).toBeTruthy();
  const media = await page.request.get('/api/media/' + old.imageId);
  expect(media.status()).toBe(200); expect(media.headers()['content-type']).toBe('image/webp');
  expect((await media.body()).subarray(8,12).toString()).toBe('WEBP');
  await page.goto('/admin/menu?item=' + id);
  await select.setInputFiles(file);await page.getByRole('button',{name:'完成圖片編輯',exact:true}).click(); await expect(dialog.getByAltText('待儲存商品圖片')).toBeVisible();
  page.once('dialog', d => d.accept());
  await dialog.getByRole('button', { name: '取消／關閉', exact: true }).click();
  expect(writes).toBe(1); expect((await read()).imageId).toBe(old.imageId);
  await page.goto('/admin/menu?item=' + id);
  await select.setInputFiles(file);await page.getByRole('button',{name:'完成圖片編輯',exact:true}).click(); await expect(dialog.getByAltText('待儲存商品圖片')).toBeVisible();
  await page.route('**/api/admin/menu/items/*/image', route => route.fulfill({ status: 503,
    json: { error: { code: 'SERVICE_UNAVAILABLE', message: '合成上傳失敗' } } }));
  await dialog.getByRole('button', { name: '儲存商品', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('合成上傳失敗');
  await expect(dialog.getByAltText('待儲存商品圖片')).toBeVisible();
  expect((await read()).imageId).toBe(old.imageId);
  await page.unroute('**/api/admin/menu/items/*/image');
  await dialog.getByRole('button', { name: '儲存商品', exact: true }).click();
  await expect(dialog).toHaveCount(0); expect((await read()).imageId).not.toBe(old.imageId);
  await page.goto('/admin/menu?item=' + id);
  await expect(dialog.getByAltText('目前商品圖片')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(errors).toEqual([]);
  await page.screenshot({ path: 'test-results/production-fallback-mobile.png', fullPage: true });
});

test('fallback codec download failure keeps the editor input and does not upload', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const native=HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function(callback,type,quality) { if(type==='image/webp')callback(null);else native.call(this,callback,type,quality); };
  });
  let writes = 0;
  page.on('request', request => { if (request.url().endsWith('/image') && request.method() !== 'GET') writes++; });
  const { file } = await openItem(page, baseURL!);
  await page.route('**/*.wasm', route => route.abort());
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('簡介', { exact: true }).fill('合成未儲存文字');
  await dialog.getByLabel('選擇商品圖片', { exact: true }).setInputFiles(file);await page.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'編輯圖片',exact:true}).getByRole('alert')).toContainText('圖片壓縮失敗');
  await page.getByRole('button',{name:'取消圖片編輯',exact:true}).click();
  await expect(dialog.getByLabel('簡介', { exact: true })).toHaveValue('合成未儲存文字');
  expect(writes).toBe(0);
});

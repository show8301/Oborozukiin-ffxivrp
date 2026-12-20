import { expect, test, type Page } from '@playwright/test';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('帳號', {exact:true}).fill('e2e-admin');
  await page.getByLabel('密碼', {exact:true}).fill('SyntheticAdmin1!');
  await page.getByRole('button', {name:'登入',exact:true}).click();
  await expect(page).toHaveURL(/\/admin/);
}

test('own drafts protect links, Back, reload and logout; save clears only the saved form', async ({page}) => {
  await login(page);
  await page.getByRole('link',{name:'本人資料維護',exact:true}).click();
  const intro = page.getByRole('textbox',{name:'個人介紹',exact:true});
  await intro.fill('本輪僅本機草稿，不寫入資料庫');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await expect(page).toHaveURL(/\/staff-portal$/);
  await expect(intro).toHaveValue('本輪僅本機草稿，不寫入資料庫');
  page.once('dialog', dialog => dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL(/\/staff-portal$/);
  await expect(intro).toHaveValue('本輪僅本機草稿，不寫入資料庫');
  page.once('dialog', dialog => dialog.dismiss());
  await page.reload({timeout:1500}).catch(error => {
    // A cancelled beforeunload produces no load event.
    if (!/Timeout|ERR_ABORTED/.test(String(error))) throw error;
  });
  await expect(intro).toHaveValue('本輪僅本機草稿，不寫入資料庫');
  let logoutRequests = 0;
  page.on('request', request => { if (request.url().endsWith('/api/auth/logout')) logoutRequests++; });
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button',{name:'登出',exact:true}).click();
  expect(logoutRequests).toBe(0);

  // A fulfilled response verifies save/reset UX without changing the local database.
  let writes = 0;
  await page.route('**/api/staff-portal/profile', async route => {
    if (route.request().method() !== 'PATCH') { await route.continue(); return; }
    writes++;
    const response = await page.request.get('/api/staff-portal/profile');
    const original = await response.json();
    await route.fulfill({json:{data:{...original.data,...route.request().postDataJSON(),version:original.data.version+1}}});
  });
  await page.getByRole('button',{name:'儲存個人資料',exact:true}).click();
  await expect(page.getByText('個人資料已更新。',{exact:true})).toBeVisible();
  expect(writes).toBe(1);
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/menu$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/staff-portal$/);
  await page.getByRole('textbox',{name:'個人介紹',exact:true}).fill('前進也保留這段草稿');
  page.once('dialog', dialog => dialog.dismiss());
  await page.goForward();
  await expect(page).toHaveURL(/\/staff-portal$/);
  await expect(page.getByRole('textbox',{name:'個人介紹',exact:true})).toHaveValue('前進也保留這段草稿');
  page.once('dialog', dialog => dialog.accept());
  await page.goForward();
  await expect(page).toHaveURL(/\/admin\/menu$/);
});

test('staff and menu sorting protect navigation; cancelling restores clean navigation', async ({page}) => {
  await login(page);
  await page.getByRole('link',{name:'店員管理',exact:true}).click();
  await page.getByRole('button',{name:/^下移 /}).first().click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/staff$/);
  await page.getByRole('button',{name:'取消排序',exact:true}).click();
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await page.getByRole('button',{name:/^下移 /}).first().click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('link',{name:'查看公開菜單 →',exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/menu$/);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('link',{name:'本人資料維護',exact:true}).click();
  await expect(page).toHaveURL(/\/staff-portal$/);
});

test('dialog drafts still protect Escape and browser Back; accessible names remain available', async ({page}) => {
  await login(page);
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await page.getByRole('button',{name:'新增商品／服務',exact:true}).click();
  await page.getByLabel('商品名稱',{exact:true}).fill('只在本機的視窗草稿');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByLabel('商品名稱',{exact:true}).press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await page.goBack();
  await expect(page.getByLabel('商品名稱',{exact:true})).toHaveValue('只在本機的視窗草稿');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button',{name:'取消／關閉',exact:true}).click();
  await page.getByRole('link',{name:'POS 點餐結帳',exact:true}).click();
  await expect(page.getByRole('button',{name:/查看營業場次/})).toBeVisible();
  await page.getByRole('button',{name:'開新訂單',exact:true}).click();
  await page.getByText('檢視可複製文字',{exact:true}).click();
  await expect(page.getByRole('textbox',{name:'遊戲用結帳明細（可選取複製）',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'取消／關閉',exact:true}).click();
});

test('independent profile and image saves preserve the other unsaved draft', async ({page}) => {
  await login(page);
  await page.getByRole('link',{name:'本人資料維護',exact:true}).click();
  const response = await page.request.get('/api/staff-portal/profile');
  const {data:profile} = await response.json();
  let profileWrites = 0, imageWrites = 0;
  await page.route('**/api/staff-portal/profile', async route => {
    if (route.request().method() === 'PATCH') {
      profileWrites++;
      await route.fulfill({json:{data:{...profile,...route.request().postDataJSON(),version:profile.version+1}}});
    } else await route.fulfill({json:{data:{...profile,version:profile.version+2}}});
  });
  await page.route('**/api/staff-portal/avatar', async route => {
    imageWrites++; await route.fulfill({status:204});
  });
  const buffer = Buffer.from(await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width=160; canvas.height=120;
    canvas.getContext('2d')!.fillRect(0,0,160,120);
    const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve,'image/png'));
    return Array.from(new Uint8Array(await blob!.arrayBuffer()));
  }));
  await page.getByRole('textbox',{name:'個人介紹',exact:true}).fill('個人資料草稿');
  await page.getByLabel('選擇形象照',{exact:true}).setInputFiles({name:'synthetic-guard.png',mimeType:'image/png',buffer});
  const editor = page.getByRole('dialog',{name:'編輯圖片',exact:true});
  await expect(editor.getByRole('button',{name:'完成圖片編輯',exact:true})).toBeEnabled();
  await editor.getByRole('button',{name:'取消圖片編輯',exact:true}).press('Escape');
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('textbox',{name:'個人介紹',exact:true})).toHaveValue('個人資料草稿');
  await page.getByLabel('選擇形象照',{exact:true}).setInputFiles({name:'synthetic-guard.png',mimeType:'image/png',buffer});
  await expect(editor.getByRole('button',{name:'完成圖片編輯',exact:true})).toBeEnabled();
  await editor.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  await expect(page.getByAltText('待儲存形象照',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'儲存個人資料',exact:true}).click();
  await expect(page.getByText('個人資料已更新。',{exact:true})).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await expect(page).toHaveURL(/\/staff-portal$/);
  await page.getByRole('textbox',{name:'個人介紹',exact:true}).fill('圖片儲存也不能重設這段草稿');
  await page.getByRole('button',{name:'儲存圖片',exact:true}).click();
  await expect(page.getByText('已儲存 1 張圖片。',{exact:true})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'個人介紹',exact:true})).toHaveValue('圖片儲存也不能重設這段草稿');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('link',{name:'菜單管理',exact:true}).click();
  await expect(page).toHaveURL(/\/staff-portal$/);
  expect(profileWrites).toBe(1); expect(imageWrites).toBe(1);
});

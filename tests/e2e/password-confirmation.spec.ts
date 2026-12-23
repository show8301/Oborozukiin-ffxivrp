import { expect, test } from "@playwright/test";

for (const mustChangePassword of [false, true]) {
  test(`confirms new password before submitting (${mustChangePassword ? 'initial login' : 'normal change'})`, async ({ page }) => {
    const session = {
      username: 'synthetic-user', roles: ['ADMIN'], staffId: null, mustChangePassword,
      expiresAt: Date.now() + 60 * 60 * 1000,
    };
    const submitted: unknown[] = [];
    await page.route('**/api/auth/me', route => route.fulfill({ json: { data: session } }));
    await page.route('**/api/auth/login', route => route.fulfill({ json: { data: session } }));
    await page.route('**/api/auth/change-password', route => {
      submitted.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    if (mustChangePassword) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/login');
      await page.getByLabel('帳號', { exact: true }).fill(session.username);
      await page.getByLabel('密碼', { exact: true }).fill('SyntheticOld1!');
      await page.getByRole('button', { name: '登入', exact: true }).click();
    } else {
      await page.goto('/change-password');
    }
    await expect(page).toHaveURL(/\/change-password$/);
    const current = page.getByLabel('目前密碼', { exact: true });
    const password = page.getByLabel(/^新密碼/);
    const confirmation = page.getByLabel('確認密碼', { exact: true });
    const submit = page.getByRole('button', { name: '儲存並重新登入', exact: true });
    await current.fill('SyntheticOld1!');
    await password.fill('SyntheticNew2!');
    await submit.click();
    expect(submitted).toHaveLength(0);
    await confirmation.fill('SyntheticNew3!');
    await submit.click();
    await expect(page.getByRole('alert')).toContainText('兩次輸入的新密碼不一致');
    await expect(confirmation).toBeFocused();
    await expect(password).toHaveValue('SyntheticNew2!');
    expect(submitted).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await confirmation.fill('SyntheticNew2!');
    await submit.click();
    await expect(page).toHaveURL(/\/login$/);
    expect(submitted).toEqual([{ currentPassword: 'SyntheticOld1!', newPassword: 'SyntheticNew2!' }]);
  });
}

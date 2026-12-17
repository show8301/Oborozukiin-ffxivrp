import { expect, test } from '@playwright/test';

const management = ['/admin/staff', '/admin/users', '/admin/menu', '/admin/orders', '/admin/schedules'];
const own = ['/staff-portal', '/staff-portal/schedules'];
const common = ['/change-password', '/'];
for (const profile of [
  { name: 'ADMIN with staff binding', roles: ['ADMIN', 'STAFF'], staffId: 'synthetic', payrollManager: true, paths: [...management, ...own, '/pos', '/payroll', ...common] },
  { name: 'STAFF', roles: ['STAFF'], staffId: 'synthetic', payrollManager: false, paths: [...own, '/payroll', ...common] },
  { name: 'payroll manager without ADMIN', roles: ['STAFF'], staffId: 'synthetic', payrollManager: true, paths: [...own, '/payroll', ...common] },
  { name: 'POS operator without staff binding', roles: ['POS_OPERATOR'], staffId: null, payrollManager: false, paths: ['/pos', ...common] },
  { name: 'first password change', roles: ['ADMIN', 'STAFF', 'POS_OPERATOR'], staffId: 'synthetic', payrollManager: true, paths: common, mustChangePassword: true },
]) {
  test(`shared navigation: ${profile.name}`, async ({ page }) => {
    // Isolate navigation rendering from business data; no remote or local writes.
    await page.route('**/api/**', route => route.fulfill({ json: route.request().url().endsWith('/auth/me')
      ? { data: { ...profile, username: 'synthetic-navigation', expiresAt: Date.now() + 3600000, mustChangePassword: profile.mustChangePassword ?? false } }
      : { error: { code: 'PREVIEW_ONLY', message: '導覽測試不載入業務資料' } }, status: route.request().url().endsWith('/auth/me') ? 200 : 503 }));
    for (const path of profile.paths.filter(path => path !== '/')) {
      await page.goto(path);
      const nav = page.getByRole('navigation', { name: '館務與帳號導覽' });
      await expect(nav).toBeVisible();
      expect(await nav.locator('a').evaluateAll(elements => elements.map(e => e.getAttribute('href')))).toEqual(profile.paths);
      await expect(nav.locator('[aria-current="page"]')).toHaveAttribute('href', path);
      await expect(nav.getByText('工作與帳號', { exact: true })).toBeVisible();
      await expect(nav.getByText('館務管理', { exact: true })).toHaveCount(profile.roles.includes('ADMIN') && !profile.mustChangePassword ? 1 : 0);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const toggle = page.getByRole('button', { name: '功能選單 · 展開' });
    await toggle.click();
    const nav = page.getByRole('navigation', { name: '館務與帳號導覽' });
    expect(await nav.locator('a').evaluateAll(elements => elements.map(e => e.getAttribute('href')))).toEqual(profile.paths);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await nav.getByRole('link', { name: '修改密碼', exact: true }).click();
    await expect(page.getByRole('button', { name: '功能選單 · 展開' })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: '功能選單 · 展開' }).click();
    await nav.getByRole('link', { name: '修改密碼', exact: true }).press('Escape');
    await expect(page.getByRole('button', { name: '功能選單 · 展開' })).toBeFocused();
    if (profile.mustChangePassword) {
      await page.goto('/admin/staff');
      await expect(page).toHaveURL(/change-password$/);
    }
  });
}

import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function chooseSchedule(page:Page,id:string) {
  await page.locator('.schedule-choice-trigger').click();
  const dialog = page.getByRole('dialog', { name:'選擇營業場次', exact:true });
  await expect(dialog).toBeVisible();
  await dialog.locator('button[data-schedule-id="'+id+'"]').click();
  await expect(dialog).toHaveCount(0);
}

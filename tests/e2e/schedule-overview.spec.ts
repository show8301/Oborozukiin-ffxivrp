import { expect,test } from '@playwright/test';
import type { ScheduleList } from '../../src/shared/schedules';
for(const width of [1280,390]) test(`admin reply overview and action grid at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});
  const id='10000000-0000-4000-8000-000000000001';
  const staff=Array.from({length:5},(_,i)=>({id:`20000000-0000-4000-8000-00000000000${i}`,nickname:`概覽合成店員${i+1}`,position:i===0?'FRONT_DESK':'SERVER',employmentStatus:'ACTIVE'}));
  const data:ScheduleList={schedules:[{id,businessDate:'2035-10-10',startsAt:Date.parse('2035-10-10T22:00:00+08:00'),endsAt:Date.parse('2035-10-11T02:00:00+08:00'),responseDeadline:Date.parse('2035-10-01T12:00:00+08:00'),status:'PENDING',version:1}],staff,replies:(['YES','YES','NO','MAYBE'] as const).map((availability,i)=>({scheduleId:id,staffId:staff[i]!.id,availability,note:'合成備註',updatedAt:1})),hasMore:false};
  const reads:string[]=[],writes:string[]=[];
  await page.route('**/api/admin/schedules**',async route=>{
    const request=route.request();if(request.method()!=='GET'){writes.push(request.method());await route.abort();return;}
    const path=new URL(request.url()).pathname;reads.push(path);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({data:path.endsWith('/events')?[]:data})});
  });
  await page.goto('/login');await page.getByLabel('帳號',{exact:true}).fill('e2e-admin');await page.getByLabel('密碼',{exact:true}).fill('SyntheticAdmin1!');await page.getByRole('button',{name:'登入',exact:true}).click();await expect(page).not.toHaveURL(/\/login$/);
  await page.goto('/admin/schedules');const card=page.getByRole('article');const overview=card.getByRole('region',{name:'回覆概覽',exact:true});
  await expect(overview).toHaveText(/回覆概覽檢視回覆狀況可以2名；無法1名；不確定1名；未回覆1名/);await expect(card.getByRole('table')).toHaveCount(0);
  const heading=await overview.getByRole('heading',{name:'回覆概覽',exact:true}).boundingBox(),view=await overview.getByRole('button',{name:'檢視回覆狀況',exact:true}).boundingBox();expect(heading!.x).toBeLessThan(view!.x);expect(heading!.y).toBeLessThan(view!.y+view!.height);expect(view!.y).toBeLessThan(heading!.y+heading!.height);
  const boxes=await Promise.all(['管理者代填','查看異動紀錄','確認營業','取消營業'].map(name=>card.getByRole('button',{name,exact:true}).boundingBox()));const overviewBox=(await overview.boundingBox())!;
  expect(boxes[0]!.y).toBeGreaterThanOrEqual(overviewBox.y+overviewBox.height);expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);expect(boxes[2]!.x).toBeLessThan(boxes[3]!.x);expect(Math.abs(boxes[0]!.y-boxes[1]!.y)).toBeLessThan(2);expect(Math.abs(boxes[2]!.y-boxes[3]!.y)).toBeLessThan(2);expect(boxes[0]!.y).toBeLessThan(boxes[2]!.y);
  const initialReads=reads.length;
  await overview.getByRole('button',{name:'檢視回覆狀況',exact:true}).click();let dialog=page.getByRole('dialog',{name:'所有店員回覆',exact:true});await expect(dialog.getByRole('row')).toHaveCount(6);await expect(dialog.getByRole('row').filter({hasText:'概覽合成店員1'})).toContainText('櫃檯');await page.keyboard.press('Escape');await expect(overview.getByRole('button',{name:'檢視回覆狀況',exact:true})).toBeFocused();expect(reads).toHaveLength(initialReads);
  await card.getByRole('button',{name:'管理者代填',exact:true}).click();dialog=page.getByRole('dialog',{name:'管理者代填',exact:true});await expect(dialog.getByRole('combobox',{name:'店員',exact:true})).toBeVisible();await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);expect(reads).toHaveLength(initialReads);
  await card.getByRole('button',{name:'查看異動紀錄',exact:true}).click();dialog=page.getByRole('dialog',{name:'異動紀錄',exact:true});await expect(dialog).toBeVisible();await expect(dialog.getByRole('list')).toHaveCount(1);await expect(dialog.getByRole('button',{name:'較新紀錄',exact:true})).toBeDisabled();expect(reads).toHaveLength(initialReads+1);await page.keyboard.press('Escape');expect(writes).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);await card.screenshot({path:`test-results/admin-overview-${width}.png`});
});

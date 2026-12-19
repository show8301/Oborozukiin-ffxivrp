import { expect,test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { defaultSchedule } from '../../src/shared/calendar';
import type { CalendarMonth } from '../../src/shared/calendar';

function fixture():CalendarMonth {
 const days=['2026-12-18','2026-12-19','2026-12-21','2026-12-22'].map(date=>({date,schedules:[defaultSchedule(date)],willing:0,legacy:false}));
 days[3]!.legacy=true;
 days[3]!.schedules.push({...defaultSchedule('2026-12-22'),id:'legacy-second',version:1,startsAt:Date.parse('2026-12-22T18:00:00+08:00'),endsAt:Date.parse('2026-12-22T20:00:00+08:00')});
 const data:CalendarMonth={month:'2026-12',days,schedules:days.flatMap(d=>d.schedules),staff:[{id:'self',nickname:'合成試用店員',position:'SERVER',employmentStatus:'ACTIVE'}],replies:[{scheduleId:days[3]!.schedules[1]!.id,staffId:'self',availability:'MAYBE',note:'保留歷史備註',updatedAt:1}],hasMore:false};
 return data;
}
async function setup(page:Page,admin:boolean){
 await page.clock.setFixedTime(new Date('2026-12-19T00:00:00Z'));
 await page.route('**/api/auth/me',r=>r.fulfill({json:{data:{id:'ui-test',username:'合成UI預覽',roles:admin?['ADMIN']:['STAFF'],staffId:'self',mustChangePassword:false,expiresAt:Date.parse('2026-12-20T00:00:00Z')}}}));
}
test('calendar admin: month read, dialog keyboard, roster, legacy and one write / one reload',async({page})=>{
 await setup(page,true);const data=fixture();let reads=0,writes=0;let release:()=>void=()=>{};
 await page.route('**/api/admin/schedules/calendar?*',r=>{reads++;return r.fulfill({json:{data}});});
 await page.route('**/api/admin/schedules/calendar/*',async r=>{writes++;const body=r.request().postDataJSON() as {willing:boolean;staffId:string};await new Promise<void>(resolve=>{release=resolve;});data.replies.push({scheduleId:data.days[1]!.schedules[0]!.id,staffId:body.staffId,availability:body.willing?'YES':'NO',note:'',updatedAt:1});data.days[1]!.willing=1;await r.fulfill({status:204});});
 await page.goto('/admin/schedules');const opener=page.getByRole('button',{name:/19.*營業/});await opener.click();const initialReads=reads;const dialog=page.getByRole('dialog');
 await expect(dialog.getByRole('button',{name:'取消／關閉'})).toBeFocused();await dialog.getByRole('checkbox').click();await expect(dialog.getByRole('checkbox')).toBeDisabled();await expect(dialog.getByRole('button',{name:'改為店休'})).toBeDisabled();
 await expect.poll(()=>writes).toBe(1);release();await expect(dialog.getByText('已儲存，月曆與名單已更新。')).toBeVisible();expect(reads).toBe(initialReads+1);expect(writes).toBe(1);await expect(dialog.locator('.calendar-roster li')).toHaveCount(1);await page.screenshot({path:'.wrangler/calendar-ui/admin-dialog.png'});
 await dialog.getByRole('button',{name:'取消／關閉'}).press('Shift+Tab');await expect(dialog.getByRole('button',{name:/所有回覆與歷史備註/})).toBeFocused();
 await page.keyboard.press('Escape');await expect(opener).toBeFocused();
 await page.getByRole('button',{name:/22.*營業/}).click();await expect(dialog.locator('.calendar-session')).toHaveCount(2);await dialog.getByText('所有回覆與歷史備註').last().click();await expect(dialog.getByText('保留歷史備註')).toBeVisible();await page.emulateMedia({reducedMotion:'reduce'});expect(await dialog.locator('.calendar-detail-summary').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');await page.keyboard.press('Escape');const beforeMonth=reads;await page.getByRole('button',{name:'下個月',exact:true}).click();await expect(page.getByRole('heading',{name:'2027 年 1 月'})).toBeVisible();await expect.poll(()=>reads).toBe(beforeMonth+1);expect(writes).toBe(1);
});
test('staff mobile: closed / started locks, saving failure and no duplicate request',async({page})=>{
 await setup(page,false);await page.setViewportSize({width:390,height:844});let reads=0,writes=0;const data=fixture();
 await page.route('**/api/staff-portal/schedules/calendar?*',r=>{reads++;return r.fulfill({json:{data}});});
 await page.route('**/api/staff-portal/schedules/calendar/*',r=>{writes++;return r.fulfill({status:409,json:{error:{code:'CONFLICT',message:'合成版本衝突'}}});});
 await page.goto('/staff-portal/schedules');await page.getByRole('button',{name:/18.*營業/}).click();const initialReads=reads;const dialog=page.getByRole('dialog');await expect(dialog.getByRole('checkbox')).toBeDisabled();await expect(dialog.getByText('場次已開始，僅管理者可調整。')).toBeVisible();await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/21.*店休/}).click();await expect(dialog.getByRole('checkbox')).toBeDisabled();await expect(dialog.getByText('店休暫停修改，原回覆保留。')).toBeVisible();await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/19.*營業/}).click();await dialog.getByRole('checkbox').click();await expect(dialog.getByRole('alert')).toContainText('尚未確認儲存');await expect(dialog.getByRole('checkbox')).not.toBeChecked();expect(reads).toBe(initialReads);expect(writes).toBe(1);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.keyboard.press('Escape');
 for(const width of [320,390,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'.wrangler/calendar-ui/staff-'+width+'.png'});}
});
test('temporary password: regenerate, fallback copy, success locks, close clears',async({page})=>{
 await setup(page,true);await page.setViewportSize({width:390,height:844});let writes=0;
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('synthetic clipboard unavailable'))}}));
 await page.route('**/api/admin/users',r=>{if(r.request().method()==='POST'){writes++;return r.fulfill({status:204});}return r.fulfill({json:{data:[]}});});
 await page.route('**/api/admin/staff',r=>r.fulfill({json:{data:[]}}));
 await page.goto('/admin/users');await page.getByRole('button',{name:'新增帳號',exact:true}).click();const dialog=page.getByRole('dialog'),input=dialog.getByLabel('本次暫時密碼');await page.screenshot({path:'.wrangler/calendar-ui/password-mobile.png',mask:[input]});const original=await input.inputValue();await dialog.getByRole('button',{name:'重新產生'}).click();const used=await input.inputValue();expect(used).not.toBe(original);
 await dialog.getByRole('button',{name:'複製',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('請手動複製');await expect(input).toBeFocused();expect(await input.evaluate(el=>(el as HTMLInputElement).selectionEnd!-(el as HTMLInputElement).selectionStart!)).toBe(16);
 await dialog.getByLabel('帳號',{exact:true}).fill('synthetic-ui-only');await dialog.getByRole('button',{name:'建立帳號',exact:true}).click();await expect(dialog.getByText('✓ 帳號已建立')).toBeVisible();await expect(dialog.getByRole('button',{name:'重新產生'})).toBeDisabled();await expect(dialog.getByRole('button',{name:'建立帳號',exact:true})).toHaveCount(0);await expect(input).toHaveValue(used);await expect(dialog.getByRole('button',{name:'複製',exact:true})).toBeEnabled();expect(writes).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);page.once('dialog',d=>d.accept());await dialog.getByRole('button',{name:'取消／關閉'}).click();await page.getByRole('button',{name:'新增帳號',exact:true}).click();expect(await page.getByLabel('本次暫時密碼').inputValue()).not.toBe(used);
});

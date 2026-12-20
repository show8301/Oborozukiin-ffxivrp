import {expect,test,type Page} from '@playwright/test';
import {businessDay} from '../../src/shared/schedules';
import {defaultSchedule,monthDates} from '../../src/shared/calendar';
const session={id:'uiux-review',username:'合成介面驗證',roles:['ADMIN','STAFF'],staffId:'staff',mustChangePassword:false,expiresAt:Date.now()+86400000};
const schedule={id:'schedule',businessDate:'2026-12-20',startsAt:1797771600000,endsAt:1797782400000};
const order=(id:string)=>({id,customerId:'customer',customer:{characterName:'合成客人'+id,server:'鳳凰'},scheduleId:schedule.id,schedule,status:'OPEN',total:100,lines:[],minimumCharge:0,note:'',version:1,createdAt:1797771600000,completedAt:null,createdBy:'actor',completedBy:null,voidReason:null,creator:'合成操作者',completer:null});
async function auth(page:Page){await page.route('**/api/auth/me',route=>route.fulfill({json:{data:session}}));}
async function pos(page:Page){
  await auth(page);
  await page.route('**/api/pos/catalog',route=>route.fulfill({json:{data:{categories:[],items:[],staff:[],schedules:[schedule],orderSchedules:[schedule],currentScheduleId:schedule.id}}}));
}

test('mobile calendar jumps within a month without requests and distinguishes missing dates',async({page})=>{
  await auth(page);await page.setViewportSize({width:390,height:844});
  const today=businessDay(Date.now()),month=today.slice(0,7);let reads=0,writes=0;
  page.on('request',request=>{if(request.method()!=='GET')writes++;});
  await page.route('**/api/staff-portal/schedules/calendar?*',route=>{
    reads++;const target=new URL(route.request().url()).searchParams.get('month')!;
    const days=monthDates(target).map((date,index)=>({date,schedules:index===0?[]:[{...defaultSchedule(date),status:index===1?'CANCELLED':'CONFIRMED'}],legacy:false,willing:0}));
    return route.fulfill({json:{data:{month:target,days,replies:[{scheduleId:days[1]!.schedules[0]!.id,staffId:'staff',availability:'YES',note:'保留'}],staff:[{id:'staff',nickname:'合成店員',position:'SERVER',employmentStatus:'ACTIVE'}],schedules:days.flatMap(day=>day.schedules),hasMore:false}}});
  });
  await page.goto('/staff-portal/schedules');
  const first=page.locator(`[data-calendar-date="${month}-01"]`);
  await expect(first).toContainText('無場次');await expect(first).not.toContainText('店休');
  await expect(page.locator(`[data-calendar-date="${month}-02"]`)).toContainText('已保留回覆');
  const before=reads;
  await page.getByRole('button',{name:'跳至今天',exact:true}).click();
  await expect(page.locator(`[data-calendar-date="${today}"]`)).toBeFocused();expect(reads).toBe(before);
  await page.getByLabel('月份',{exact:true}).fill('2027-02');
  await expect(page.locator('[data-calendar-date="2027-02-01"]')).toBeVisible();
  const changed=reads;await page.getByRole('button',{name:'跳至今天',exact:true}).click();
  await expect(page.locator(`[data-calendar-date="${today}"]`)).toBeFocused();expect(reads).toBe(changed+1);expect(writes).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test('records only apply explicit queries and export exactly the applied conditions',async({page})=>{
  await auth(page);await page.setViewportSize({width:390,height:844});let reads=0;
  await page.route(/\/api\/admin\/orders(?:\?.*)?$/,route=>{reads++;if(new URL(route.request().url()).searchParams.get('characterName')==='失敗條件')return route.fulfill({status:503,json:{error:{message:'合成查詢錯誤'}}});return route.fulfill({json:{data:{orders:[order('one')],hasMore:false,summary:{matched:1,effectiveCount:0,effectiveTotal:0}}}});});
  await page.route('**/api/admin/orders/one',route=>route.fulfill({json:{data:{order:order('one'),events:[{action:'CART_UPDATED',actor:'合成操作者',occurred_at:1797771600000,detail_json:JSON.stringify({detail:{lines:[{name:'合成茶',quantity:2,unitPrice:100,unitLabel:'杯'}],note:''}})}]}}}));
  await page.goto('/admin/orders');
  await expect(page.getByRole('cell',{name:/未結帳/})).toBeVisible();
  const before=reads;await page.getByLabel('角色名稱',{exact:true}).fill('新條件');
  await expect(page.getByRole('button',{name:'匯出目前查詢結果 CSV',exact:true})).toBeDisabled();expect(reads).toBe(before);
  await expect(page.getByText('篩選條件尚未套用，請按「查詢」。',{exact:true})).toBeVisible();
  await page.getByText('更多篩選',{exact:true}).click();
  await page.getByRole('combobox',{name:'日期基準',exact:true}).selectOption('completed');
  await page.getByLabel('從',{exact:true}).fill('2026-12-01');
  await page.getByRole('button',{name:'查詢',exact:true}).click();
  const link=page.getByRole('link',{name:'匯出目前查詢結果 CSV',exact:true});await expect(link).toBeVisible();
  const url=new URL((await link.getAttribute('href'))!,'http://localhost');expect(url.searchParams.get('characterName')).toBe('新條件');expect(url.searchParams.get('from')).toBe('2026-12-01');expect(url.searchParams.get('dateField')).toBe('completed');expect(reads).toBe(before+1);
  await page.getByLabel('角色名稱',{exact:true}).fill('失敗條件');await page.getByRole('button',{name:'查詢',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('原有查詢結果保留');
  await expect(page.getByText(/角色名稱包含：新條件/)).toBeVisible();
  await expect(page.getByRole('button',{name:'匯出目前查詢結果 CSV',exact:true})).toBeDisabled();
  await expect(page.getByRole('cell',{name:/合成客人one/})).toBeVisible();
  await page.getByRole('button',{name:'明細',exact:true}).click();await page.getByText('異動紀錄（最多 100 筆）',{exact:true}).click();
  await expect(page.getByText('更新訂單明細',{exact:true})).toBeVisible();await expect(page.getByText('合成茶 × 2 杯 · 單價 100 Gil',{exact:true})).toBeVisible();
  await expect(page.getByText('原始資料',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
});

test('POS append retains rows and keyboard focus, ignores duplicate activation and deduplicates results',async({page})=>{
  await pos(page);let release=()=>{},appends=0;
  const ready=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/pos/order-list?*',async route=>{
    const offset=new URL(route.request().url()).searchParams.get('offset');
    if(offset){appends++;await ready;await route.fulfill({json:{data:{orders:[order('two'),order('three')],hasMore:false}}});}
    else await route.fulfill({json:{data:{orders:[order('one'),order('two')],hasMore:true}}});
  });
  await page.goto('/pos');const more=page.getByRole('button',{name:'載入更多訂單',exact:true});await more.click();
  const pending=page.getByRole('button',{name:'載入更多訂單中…',exact:true});await pending.press('Enter');
  await expect(page.getByRole('cell',{name:/合成客人one/})).toBeVisible();await expect(pending).toBeFocused();expect(appends).toBe(1);
  release();const done=page.getByRole('button',{name:'已載入全部訂單',exact:true});await expect(done).toBeFocused();await expect(done).toHaveAttribute('aria-disabled','true');
  await expect(page.locator('tbody tr')).toHaveCount(3);await expect(page.getByRole('status')).toContainText('新增 1 筆，已載入 3 筆訂單。');
});

test('POS failed append can retry without hiding or clearing existing orders',async({page})=>{
  await pos(page);let appends=0;
  await page.route('**/api/pos/order-list?*',route=>{
    if(new URL(route.request().url()).searchParams.has('offset')){
      appends++;return appends===1?route.fulfill({status:503,json:{error:{message:'合成讀取失敗'}}}):route.fulfill({json:{data:{orders:[order('two')],hasMore:false}}});
    }
    return route.fulfill({json:{data:{orders:[order('one')],hasMore:true}}});
  });
  await page.goto('/pos');await page.getByRole('button',{name:'載入更多訂單',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('原有訂單保留');await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button',{name:'載入更多訂單',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);expect(appends).toBe(2);
});

test('POS ignores a stale append after switching query',async({page})=>{
  await pos(page);let release=()=>{},delivered=()=>{};const ready=new Promise<void>(resolve=>{release=resolve;});const complete=new Promise<void>(resolve=>{delivered=resolve;});
  await page.route('**/api/pos/order-list?*',async route=>{
    const params=new URL(route.request().url()).searchParams;
    if(params.has('offset')){await ready;await route.fulfill({json:{data:{orders:[order('stale')],hasMore:false}}});delivered();}
    else await route.fulfill({json:{data:{orders:[order(params.get('q')?'new-query':'one')],hasMore:!params.get('q')}}});
  });
  await page.goto('/pos');await page.getByRole('button',{name:'載入更多訂單',exact:true}).click();
  await page.getByLabel('本場次客人名稱',{exact:true}).fill('新查詢');await page.getByRole('button',{name:'搜尋訂單',exact:true}).click();
  await expect(page.getByRole('cell',{name:/合成客人new-query/})).toBeVisible();release();await complete;
  await expect(page.getByRole('button',{name:'已載入全部訂單',exact:true})).toBeVisible();await expect(page.getByRole('cell',{name:/合成客人stale/})).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

const layer='.public-loading';

// The fake clock does not advance CSS animations. Their actual completion is
// covered by the real-frame regression below; send the event for clock cases.
async function completeClose(page: import('@playwright/test').Page) {
  const panel=page.locator('.public-loading.is-page:not(.is-door-closed) .paper-door-panels>span').first();
  if (await panel.count()) await panel.dispatchEvent('animationend',{animationName:'paper-door-close-left'});
  await expect(page.locator('.public-experience-content').locator('..')).not.toHaveAttribute('inert');
  await page.clock.runFor(60);
}


test('first umbrella remains intact and page doors close before navigation, then open', async ({page}) => {
  await page.clock.install({time:new Date('2030-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2030-01-01T00:00:01Z'));
  await page.route('**/api/public/rankings',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/about');
  const entrance=page.getByRole('dialog',{name:'朧月館',exact:true});
  await page.clock.runFor(1000); await expect(entrance).not.toHaveClass(/is-leaving/);
  await page.clock.runFor(850); await expect(entrance).toHaveClass(/is-leaving/);
  expect(await entrance.locator('.public-loading-veil').evaluate(el=>getComputedStyle(el).animationName)).toBe('entrance-veil-sweep');
  await page.clock.runFor(1500); await expect(entrance).toHaveCount(1);
  await page.clock.runFor(200); await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('link',{name:'排行榜',exact:true}).click();
  await expect(page.locator('.about-booklet')).toHaveCount(1);
  await expect(page.getByRole('dialog',{name:'讀取中',exact:true})).toHaveCount(1);
  await page.clock.runFor(200); await expect(page.locator('.about-booklet')).toHaveCount(1);
  await page.clock.runFor(250); await completeClose(page); await expect(page.locator('.about-booklet')).toHaveCount(0);
  await expect(page.locator('.paper-door-panels > span')).toHaveCount(2);
  await expect(page.locator('.public-loading-umbrella')).toHaveCount(0);
  await page.clock.runFor(500); await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
});

test('slow loading overlaps minimums, preserves errors and does not add requests', async ({page}) => {
  await page.clock.install(); await page.setViewportSize({width:390,height:844});
  let releaseStaff=()=>{},releaseMenu=()=>{},staffReads=0,menuReads=0;
  const staffReady=new Promise<void>(resolve=>{releaseStaff=resolve;});
  const menuReady=new Promise<void>(resolve=>{releaseMenu=resolve;});
  await page.route('**/api/public/staff',async route=>{staffReads++;await staffReady;await route.fulfill({json:{data:{}}});});
  await page.route('**/api/public/menu',async route=>{menuReads++;await menuReady;await route.fulfill({status:503,json:{error:{code:'TEST_UNAVAILABLE',message:'合成測試：菜單暫時無法讀取'}}});});
  await page.goto('/staff');
  const entrance=page.getByRole('dialog',{name:'朧月館',exact:true});
  await expect(entrance.getByRole('button')).toHaveCount(0);
  await page.keyboard.press('Tab'); await expect(entrance).toBeFocused();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('hidden');
  await page.clock.runFor(2500); await expect(entrance).not.toHaveClass(/is-leaving/);
  const staffBaseline=staffReads; releaseStaff();
  await page.getByText('目前沒有公開的店員資料',{exact:true}).waitFor({state:'attached'});
  await page.clock.runFor(1700); await expect(entrance).toHaveCount(0);
  await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  // The initial umbrella has cleared; native navigation now works.
  await page.getByRole('button',{name:'選單',exact:true}).click();
  await page.getByRole('link',{name:'菜單',exact:true}).click();
  await page.clock.runFor(450); await completeClose(page);
  const next=page.getByRole('dialog',{name:'讀取中',exact:true});
  await page.clock.runFor(1200); await expect(next).not.toHaveClass(/is-leaving/);
  await expect.poll(()=>menuReads).toBe(staffBaseline);
  const menuBaseline=menuReads; releaseMenu();
  await page.getByRole('alert',{includeHidden:true}).waitFor({state:'attached'});
  await page.clock.runFor(750); await expect(next).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('合成測試：菜單暫時無法讀取');
  await expect(page.locator('main')).toBeFocused();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
  await page.clock.runFor(1100); await expect(page.locator(layer)).toHaveCount(0);
  expect(staffReads).toBe(staffBaseline); expect(menuReads).toBe(menuBaseline);
});

test('reduced motion skips doors, including a preference change while opening', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'}); await page.clock.install();
  await page.goto('/about'); await page.clock.runFor(100);
  await expect(page.locator(layer)).toHaveCount(0); await expect(page.locator('main')).toBeFocused();
  await page.getByRole('link',{name:'首頁',exact:true}).click();
  await page.clock.runFor(100); await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('link',{name:'關於本院',exact:true}).click();
  await page.clock.runFor(450); await completeClose(page); await expect(page.locator(layer)).toHaveClass(/is-leaving/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator(layer)).toHaveCount(0);
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
});

test('Escape removes the screen immediately without cancelling a pending request', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  let release=()=>{}; const ready=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/public/staff',async route=>{await ready;await route.fulfill({json:{data:{}}});});
  await page.goto('/staff');
  const loading=page.getByRole('dialog',{name:'朧月館',exact:true});
  await expect(loading).toBeVisible();
  expect(await loading.locator('.public-wagasa-spin').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.keyboard.press('Escape'); await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.getByRole('status').filter({hasText:'載入店員資料中'})).toBeVisible();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
  release(); await expect(page.getByText('目前沒有公開的店員資料',{exact:true})).toBeVisible();
});

test('both screens stop at 30 seconds without new requests or reappearing after a late response', async ({page}) => {
  await page.clock.install();
  let releaseStaff=()=>{},releaseMenu=()=>{},staffReads=0,menuReads=0;
  const staffReady=new Promise<void>(resolve=>{releaseStaff=resolve;});
  const menuReady=new Promise<void>(resolve=>{releaseMenu=resolve;});
  await page.route('**/api/public/staff',async route=>{staffReads++;await staffReady;await route.fulfill({json:{data:{}}});});
  await page.route('**/api/public/menu',async route=>{menuReads++;await menuReady;await route.fulfill({status:503,json:{error:{code:'TEST_UNAVAILABLE',message:'合成逾時後錯誤'}}});});
  await page.goto('/staff');
  await page.clock.runFor(29_000); await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.clock.runFor(1100); await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  const staffBaseline=staffReads; releaseStaff();
  await expect(page.getByText('目前沒有公開的店員資料',{exact:true})).toBeVisible();
  await expect(page.locator(layer)).toHaveCount(0);
  await page.getByRole('link',{name:'菜單',exact:true}).click();
  await page.clock.runFor(450); await completeClose(page);
  await expect(page.getByRole('dialog',{name:'讀取中',exact:true})).toBeVisible();
  await expect.poll(()=>menuReads).toBeGreaterThan(0);
  await page.clock.runFor(29_000); await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.clock.runFor(1100); await expect(page.locator(layer)).toHaveCount(0);
  await expect.poll(()=>menuReads).toBe(staffBaseline);
  const menuBaseline=menuReads; releaseMenu();
  await expect(page.getByRole('alert')).toContainText('合成逾時後錯誤');
  expect(staffReads).toBe(staffBaseline); expect(menuReads).toBe(menuBaseline);
});

test('same-page pending cycles retain the StrictMode request baseline and restore focus', async ({page}) => {
  await page.clock.install();
  let guestReads=0,staffReads=0;
  await page.route('**/api/public/rankings',route=>{guestReads++;return route.fulfill({json:{data:{month:'2026-12',entries:[]}}});});
  await page.route('**/api/public/rankings/staff',route=>{staffReads++;return route.fulfill({json:{data:{month:'2026-12',entries:[]}}});});
  await page.goto('/rankings'); await page.clock.runFor(3600);
  await expect(page.locator(layer)).toHaveCount(0);
  const baseline={guest:guestReads,staff:staffReads};
  const staff=page.getByRole('button',{name:'店員熱門榜',exact:true});
  await staff.click(); await page.clock.runFor(1100);
  await expect(page.locator(layer)).toHaveCount(0);
  await page.getByRole('button',{name:'客人消費榜',exact:true}).click();
  await page.clock.runFor(1100); await expect(page.locator(layer)).toHaveCount(0);
  await staff.focus(); await page.clock.runFor(1000); await expect(staff).toBeFocused();
  expect(staffReads-baseline.staff).toBe(baseline.guest); expect(guestReads-baseline.guest).toBe(baseline.guest);
});

test('page doors have intermediate frames and stay below the sticky compact header', async ({page}) => {
  await page.goto('/about'); await expect(page.locator(layer)).toHaveCount(0,{timeout:10000});
  await expect.poll(async ()=>(await page.locator('.site-header').boundingBox())?.y).toBe(0);
  const before=await page.locator('main').evaluate(el=>el.getBoundingClientRect().top+scrollY);
  await page.evaluate(()=>scrollTo({top:600,behavior:'instant'}));
  await expect(page.locator('.header-inner')).toHaveCSS('height','76px');
  await expect.poll(async ()=>(await page.locator('.site-header').boundingBox())?.y).toBe(0);
  expect(await page.locator('main').evaluate(el=>el.getBoundingClientRect().top+scrollY)).toBeCloseTo(before,1);
  await page.getByRole('navigation',{name:'網站導覽'}).getByRole('link',{name:'首頁',exact:true}).click();
  const frames=await page.evaluate(()=>new Promise<{x:number;opacity:number;gap:number}[]>(resolve=>{
    const samples:{x:number;opacity:number;gap:number}[]=[]; const end=performance.now()+1100;
    const sample=()=>{const panel=document.querySelector('.paper-door-panels>span');
      const door=panel?.closest('.public-loading');const row=document.querySelector('.header-inner');
      if(panel&&door&&row)samples.push({x:new DOMMatrix(getComputedStyle(panel).transform).m41,opacity:Number(getComputedStyle(document.querySelector('.site-header')!).opacity),gap:door.getBoundingClientRect().top-row.getBoundingClientRect().bottom});
      if(performance.now()<end)requestAnimationFrame(sample);else resolve(samples);
    };requestAnimationFrame(sample);
  }));
  expect(frames.some(f=>f.x < -10 && f.x > -600)).toBe(true);
  expect(frames.every(f=>f.opacity===1&&Math.abs(f.gap)<1)).toBe(true);
  await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator('.header-inner')).toHaveCSS('height','112px');
  expect((await page.locator('.site-header').boundingBox())?.y).toBe(0);
});

test('fast page doors never reveal the waiting logo, including the opening frame', async ({page}) => {
  await page.clock.install();
  await page.route('**/api/public/rankings',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/rankings'); await page.clock.runFor(4300);
  await expect(page.locator(layer)).toHaveCount(0);
  await page.getByRole('link',{name:'關於本院',exact:true}).click();
  await page.clock.runFor(200);
  await expect(page.locator(layer)).not.toHaveClass(/is-indicator-visible/);
  await expect(page.locator('.public-loading-copy')).toHaveCSS('opacity','0');
  await page.clock.runFor(250); await completeClose(page);
  await expect(page.locator(layer)).toHaveClass(/is-leaving/);
  await expect(page.locator(layer)).not.toHaveClass(/is-indicator-visible/);
  await expect(page.locator('.public-loading-copy')).toHaveCSS('opacity','0');
  await expect(page.locator('.public-loading-copy')).toHaveCSS('animation-name','none');
  await page.clock.runFor(500); await expect(page.locator(layer)).toHaveCount(0);
});

test('waiting logo appears only after 600ms behind closed doors and never delays readiness or repeats requests', async ({page}) => {
  await page.clock.install({time:new Date('2030-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2030-01-01T00:00:01Z'));
  let release=()=>{},reads=0; const ready=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/public/staff',async route=>{reads++;await ready;await route.fulfill({json:{data:{}}});});
  await page.goto('/about'); await page.clock.runFor(4300);
  await page.getByRole('link',{name:'店員介紹',exact:true}).click();
  await page.clock.runFor(450); await completeClose(page);
  await expect(page.locator(layer)).toHaveClass(/is-door-closed/);
  const baseline=reads;
  await page.clock.runFor(450);
  await expect(page.locator(layer)).not.toHaveClass(/is-indicator-visible/);
  await page.clock.runFor(100);
  await expect(page.locator(layer)).toHaveClass(/is-indicator-visible/);
  release(); await page.getByText('目前沒有公開的店員資料',{exact:true}).waitFor({state:'attached'});
  await page.clock.runFor(500); await expect(page.locator(layer)).toHaveCount(0);
  expect(reads).toBe(baseline);
});

test('route handoff stays covered on a throttled mobile viewport', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.route('**/api/public/rankings',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/about'); await expect(page.locator(layer)).toHaveCount(0,{timeout:10000});
  const client=await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate',{rate:4});
  for(const destination of ['排行榜','關於本院']) {
    await page.getByRole('button',{name:'選單',exact:true}).click();
    const recording=page.evaluate(()=>new Promise<{uncovered:number;committed:boolean;closed:boolean}>(resolve=>{
      const original=document.querySelector('main h1')?.textContent;
      let seen=false,committed=false,closed=false,uncovered=0;
      const end=performance.now()+1400;
      const sample=()=>{
        const layers=Array.from(document.querySelectorAll('.public-loading.is-page'));
        if(layers.some(root=>getComputedStyle(root.querySelector('.paper-door-panels>span')!).animationName.includes('close')))seen=true;
        if(seen&&document.querySelector('main h1')?.textContent!==original)committed=true;
        if(seen&&!committed&&!layers.length)uncovered++;
        for(const root of layers){
          const panels=root.querySelectorAll('.paper-door-panels>span');
          if(panels.length===2&&Math.abs(panels[1]!.getBoundingClientRect().left-panels[0]!.getBoundingClientRect().right)<1)closed=true;
        }
        if(performance.now()<end)requestAnimationFrame(sample);else resolve({uncovered,committed,closed});
      };requestAnimationFrame(sample);
    }));
    await page.getByRole('link',{name:destination,exact:true}).click();
    expect(await recording).toEqual({uncovered:0,committed:true,closed:true});
    await expect(page.locator(layer)).toHaveCount(0);
    await expect(page.locator('main')).toBeFocused();
    expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
  }
});

import { expect, test } from '@playwright/test';

const layer='.public-loading';

test('minimums remain intact; first exit lasts 1.6s and page exit 1.5s with earlier interaction handoff', async ({page}) => {
  // Freeze before navigation: assertion/asset wall time must not advance the
  // narrow 100ms handoff boundary, especially with a decorative RAF running.
  await page.clock.install({time:new Date('2030-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2030-01-01T00:00:01Z'));
  await page.route('**/api/public/rankings',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/about');
  const entrance=page.getByRole('dialog',{name:'朧月館',exact:true});
  await page.clock.runFor(1000); await expect(entrance).not.toHaveClass(/is-leaving/);
  await page.clock.runFor(850); await expect(entrance).toHaveClass(/is-leaving/);
  expect(await entrance.locator('.public-loading-copy').evaluate(el=>getComputedStyle(el).animationName)).toBe('loading-paper-out');
  expect(await entrance.locator('.public-loading-umbrella').evaluate(el=>getComputedStyle(el).animationName)).toBe('wagasa-depart');
  await page.clock.runFor(600); await expect(entrance).toHaveCount(1);
  await page.clock.runFor(100); await expect(entrance).toHaveCount(0);
  await expect(page.locator(layer)).toHaveClass(/is-entrance.*is-released/);
  await expect(page.locator('.public-experience-content')).not.toHaveAttribute('inert');
  expect(await page.locator(layer).evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');
  await expect(page.locator('main')).toBeFocused();
  await page.clock.runFor(700); await expect(page.locator(layer)).toHaveCount(1);
  await page.clock.runFor(200); await expect(page.locator(layer)).toHaveCount(0);
  await page.getByRole('link',{name:'排行榜',exact:true}).click();
  const next=page.getByRole('dialog',{name:'片刻，續一席月夜',exact:true});
  await page.clock.runFor(400); await expect(next).not.toHaveClass(/is-leaving/);
  await page.clock.runFor(450); await expect(next).toHaveClass(/is-leaving/);
  await expect(next.locator('.wagasa-fold-leaf')).toHaveCount(24);
  expect(await next.locator('.wagasa-fold-leaf').first().evaluate(el=>getComputedStyle(el).animationName)).toBe('wagasa-pleat');
  await page.clock.runFor(500); await expect(next).toHaveCount(1);
  await page.clock.runFor(200); await expect(next).toHaveCount(0);
  await expect(page.locator(layer)).toHaveClass(/is-page.*is-released/);
  await expect(page.locator('main')).toBeFocused();
  await page.clock.runFor(600); await expect(page.locator(layer)).toHaveCount(1);
  await page.clock.runFor(200); await expect(page.locator(layer)).toHaveCount(0);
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
  await page.clock.runFor(1200); await expect(entrance).toHaveCount(0);
  await expect(page.locator(layer)).toHaveClass(/is-released/);
  await expect(page.locator('main')).toBeFocused();
  // The umbrella may still be departing; native navigation must already work.
  await page.getByRole('button',{name:'選單',exact:true}).click();
  await page.getByRole('link',{name:'菜單',exact:true}).click();
  const next=page.getByRole('dialog',{name:'片刻，續一席月夜',exact:true});
  await page.clock.runFor(1200); await expect(next).not.toHaveClass(/is-leaving/);
  const menuBaseline=menuReads; releaseMenu();
  await page.getByRole('alert',{includeHidden:true}).waitFor({state:'attached'});
  await page.clock.runFor(750); await expect(next).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('合成測試：菜單暫時無法讀取');
  await expect(page.locator('main')).toBeFocused();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
  await page.clock.runFor(800); await expect(page.locator(layer)).toHaveCount(0);
  expect(staffReads).toBe(staffBaseline); expect(menuReads).toBe(menuBaseline);
});

test('reduced motion skips the minimum and the complete exit, including a preference change mid-exit', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'}); await page.clock.install();
  await page.goto('/about'); await page.clock.runFor(100);
  await expect(page.locator(layer)).toHaveCount(0); await expect(page.locator('main')).toBeFocused();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('link',{name:'首頁',exact:true}).click();
  await page.keyboard.press('Escape'); await expect(page.locator(layer)).toHaveCount(0);
  await page.getByRole('link',{name:'關於本院',exact:true}).click();
  await page.clock.runFor(850); await expect(page.locator(layer)).toHaveClass(/is-leaving/);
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
  await expect(page.getByRole('dialog',{name:'片刻，續一席月夜',exact:true})).toBeVisible();
  await expect.poll(()=>menuReads).toBeGreaterThan(0);
  await page.clock.runFor(29_000); await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.clock.runFor(1100); await expect(page.locator(layer)).toHaveCount(0);
  const menuBaseline=menuReads; releaseMenu();
  await expect(page.getByRole('alert')).toContainText('合成逾時後錯誤');
  expect(staffReads).toBe(staffBaseline); expect(menuReads).toBe(menuBaseline);
});

test('new loading during a decorative tail gets its own minimum and finishing does not steal focus', async ({page}) => {
  await page.clock.install();
  await page.route('**/api/public/rankings',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.route('**/api/public/rankings/staff',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/rankings'); await page.clock.runFor(3000);
  await expect(page.locator(layer)).toHaveClass(/is-entrance.*is-released/);
  const staff=page.getByRole('button',{name:'店員熱門榜',exact:true});
  await staff.click(); await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.locator(layer)).toHaveClass(/is-page/);
  await page.getByText('本月尚無可公開的店員業績',{exact:true}).waitFor({state:'attached'});
  await page.clock.runFor(400); await expect(page.locator(layer)).not.toHaveClass(/is-leaving/);
  await page.clock.runFor(450); await expect(page.locator(layer)).toHaveClass(/is-leaving/);
  await page.clock.runFor(700); await expect(page.getByRole('dialog')).toHaveCount(0);
  await staff.focus(); await page.clock.runFor(1000);
  await expect(page.locator(layer)).toHaveCount(0); await expect(staff).toBeFocused();
});

test('real SVG frames show pleats gathering into a tip before the last fade', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/public/rankings',route=>route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/about');
  const firstFrames=await page.evaluate(()=>new Promise<{back:number;y:number}[]>(resolve=>{
    const frames:{back:number;y:number}[]=[];
    const end=performance.now()+4000;
    const sample=()=>{
      const root=document.querySelector('.public-loading.is-entrance');
      if(root){
        const umbrella=root.querySelector('.public-loading-umbrella')!;
        frames.push({back:Number(getComputedStyle(root.querySelector('.public-loading-backdrop')!).opacity),y:new DOMMatrix(getComputedStyle(umbrella).transform).m42});
      }
      if(performance.now()<end)requestAnimationFrame(sample);else resolve(frames);
    };requestAnimationFrame(sample);
  }));
  expect(firstFrames.some(f=>f.back>.05&&f.back<.95&&Math.abs(f.y)<1)).toBe(true);
  expect(firstFrames.some(f=>f.back<.01&&f.y>20)).toBe(true);
  expect(firstFrames.every(f=>f.back<.02||Math.abs(f.y)<1)).toBe(true);
  await expect(page.locator(layer)).toHaveCount(0);
  await page.getByRole('link',{name:'排行榜',exact:true}).click();
  const frames=await page.evaluate(()=>new Promise<{blocking:boolean;back:number;a:number;d:number;tip:number;opacity:number}[]>(resolve=>{
    const frames:{blocking:boolean;back:number;a:number;d:number;tip:number;opacity:number}[]=[];
    const end=performance.now()+2500;
    const sample=()=>{
      const root=document.querySelector('.public-loading.is-page');
      const leaf=root?.querySelector('.wagasa-fold-leaf');
      if(root&&leaf){
        const matrix=new DOMMatrix(getComputedStyle(leaf).transform);
        frames.push({blocking:!root.classList.contains('is-released'),back:Number(getComputedStyle(root.querySelector('.public-loading-backdrop')!).opacity),a:matrix.a,d:matrix.d,tip:Number(getComputedStyle(root.querySelector('.wagasa-fold-tip')!).opacity),opacity:Number(getComputedStyle(root.querySelector('.public-loading-umbrella')!).opacity)});
      }
      if(performance.now()<end)requestAnimationFrame(sample);else resolve(frames);
    };requestAnimationFrame(sample);
  }));
  expect(frames.some(f=>f.blocking&&f.back>.5&&Math.abs(f.a-1)<.01&&Math.abs(f.d-1)<.01)).toBe(true);
  expect(frames.some(f=>!f.blocking&&f.back<.02&&Math.abs(f.a-f.d)>.1)).toBe(true);
  expect(frames.some(f=>f.tip>.9&&Math.max(Math.abs(f.a),Math.abs(f.d))<.04&&f.opacity>.5)).toBe(true);
  await expect(page.locator(layer)).toHaveCount(0);
});

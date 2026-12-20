import { expect, test } from '@playwright/test';

async function ready(page: import('@playwright/test').Page) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
}

test('story groups reveal once, decorative light follows scrolling and keyboard focus stays immediate', async ({page}) => {
  await page.goto('/about'); await ready(page);
  const guideline=page.locator('.about-guideline').last();
  await expect(guideline).toHaveCSS('opacity','0');
  await guideline.scrollIntoViewIfNeeded();
  await expect(guideline).toHaveClass(/is-revealed/);
  await page.waitForTimeout(150);
  const middle=await guideline.evaluate(el=>Number(getComputedStyle(el).opacity));
  expect(middle).toBeGreaterThan(0); expect(middle).toBeLessThan(.98);
  await expect(guideline).toHaveCSS('opacity','1');
  const light=page.locator('#guidelines');
  await expect(light).toHaveClass(/is-in-view/);
  await expect.poll(()=>guideline.evaluate(el=>el.getAnimations().filter(a=>a.playState==='running').length)).toBe(0);
  const animationStart=await guideline.evaluate(el=>el.getAnimations()[0]?.startTime);
  await page.locator('.site-header').scrollIntoViewIfNeeded();
  await expect(light).not.toHaveClass(/is-in-view/);
  await expect(guideline).toHaveClass(/is-revealed/);
  expect(await guideline.evaluate(el=>getComputedStyle(el).opacity)).toBe('1');
  await guideline.scrollIntoViewIfNeeded();
  await expect(light).toHaveClass(/is-in-view/);
  expect(await guideline.evaluate(el=>el.getAnimations()[0]?.startTime)).toBe(animationStart);
  const notice=page.getByRole('link',{name:'查看首頁公告 →',exact:true});
  await notice.focus();
  await expect(notice).toHaveClass(/is-focus-revealed/);
  expect(await notice.evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.public-reveal')).toHaveCount(0);
  await expect(page.locator('.public-light-surface')).toHaveCount(0);
  expect(await page.locator('.page-banner > .container').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await expect(notice).toBeFocused();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(page.locator('.about-guideline').first()).toHaveClass(/public-reveal/);
});

test('mobile menu uses native category anchors, keeps all items/prices, and scrolling sends no extra requests', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  let reads=0;
  const category=(id:string,name:string)=>({id,name,items:Array.from({length:8},(_,i)=>({id:`${id}-${i}`,categoryId:id,name:`合成品項 ${id} ${i+1}`,description:'合成長文字，確認分類定位與完整內容。',price:200000+i*10000,unitLabel:'份／每次',imageId:null,isActive:true,isLimited:false,isRecommended:false}))});
  await page.route('**/api/public/menu',route=>{reads++;return route.fulfill({json:{data:{categories:[category('tea','合成飲品茶點'),category('service','合成服務項目')]}}});});
  await page.goto('/menu'); await ready(page);
  const baseline=reads;
  await expect(page.locator('.menu-item')).toHaveCount(16);
  await expect(page.locator('#category-service .menu-item').first()).toHaveCSS('opacity','0');
  await page.getByRole('link',{name:'合成服務項目',exact:true}).press('Enter');
  await expect(page).toHaveURL(/#category-service$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#category-service .menu-item').first()).toHaveClass(/is-revealed/);
  await page.waitForTimeout(150);
  const menuMiddle=await page.locator('#category-service .menu-item').first().evaluate(el=>Number(getComputedStyle(el).opacity));
  expect(menuMiddle).toBeGreaterThan(0); expect(menuMiddle).toBeLessThan(.98);
  await expect(page.locator('#category-service .menu-item').first()).toHaveCSS('opacity','1');
  await expect(page.locator('#category-service')).toContainText('份／每次');
  await page.locator('#category-service .menu-item').last().scrollIntoViewIfNeeded();
  await expect(page.locator('#category-service .menu-item').last()).toHaveClass(/is-revealed/);
  expect(reads).toBe(baseline);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:320,height:568});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.public-reveal')).toHaveCount(0);
  await page.getByRole('link',{name:'合成飲品茶點',exact:true}).press('Enter');
  await expect(page).toHaveURL(/#category-tea$/);
  expect(reads).toBe(baseline);
  expect(await page.locator('#category-tea > .section-heading').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
});

test('dynamic ranking boards and tied places reveal as groups without new reads or changing values', async ({page}) => {
  let guestReads=0,staffReads=0;
  await page.route('**/api/public/rankings',route=>{guestReads++;return route.fulfill({json:{data:{month:'2026-12',entries:[1,2,2,2,5,6].map((rank,i)=>({rank,characterName:`合成客人 ${i+1}`,server:'鳳凰',amount:600000-i*10000}))}}});});
  await page.route('**/api/public/rankings/staff',route=>{staffReads++;return route.fulfill({json:{data:{month:'2026-12',entries:[1,2,3,4,5].map((rank,i)=>({rank,staffId:`staff-${i}`,nickname:`合成店員 ${i+1}`,imageId:null}))}}});});
  await page.goto('/rankings'); await ready(page);
  const guests=guestReads;
  await expect(page.locator('.ranking-featured')).toHaveClass(/is-revealed/);
  expect(await page.locator('.ranking-featured > li').evaluateAll(rows=>rows.map(row=>(row as HTMLLIElement).value))).toEqual([1,2,2]);
  await expect(page.locator('.ranking-list > li')).toHaveCount(3);
  await expect(page.locator('.ranking-list > li').last()).toHaveCSS('opacity','0');
  await page.locator('.ranking-list > li').last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const rankMiddle=await page.locator('.ranking-list > li').last().evaluate(el=>Number(getComputedStyle(el).opacity));
  expect(rankMiddle).toBeGreaterThan(0); expect(rankMiddle).toBeLessThan(.98);
  await expect(page.locator('.ranking-list > li').last()).toHaveCSS('opacity','1');
  await expect(page.locator('.ranking-list > li').last()).toHaveClass(/is-revealed/);
  await expect(page.locator('.ranking-content')).toContainText('600,000');
  expect(guestReads).toBe(guests);
  const staffButton=page.getByRole('button',{name:'店員熱門榜',exact:true});
  await staffButton.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.ranking-featured h3').first()).toHaveText('合成店員 1');
  await expect(page.locator('.ranking-featured')).toHaveClass(/is-revealed/);
  const staff=staffReads;
  await page.locator('.ranking-list > li').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.ranking-list > li').last()).toHaveClass(/is-revealed/);
  expect(staffReads).toBe(staff);
  await expect(page.locator('.rank-value')).toHaveCount(0);
  // Existing full-screen data loading returns focus to main.
  await expect(page.locator('main')).toBeFocused();
});


test('loading hands off to a monotonic title reveal without a second brightness wash', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/about');
  const frames=await page.evaluate(()=>new Promise<{cover:number;title:number;wash:boolean}[]>(resolve=>{
    const frames:{cover:number;title:number;wash:boolean}[]=[];
    const until=performance.now()+4200;
    const sample=()=>{
      const title=document.querySelector('.page-banner > .container');
      const loading=document.querySelector('.public-loading');
      if(title)frames.push({cover:loading?Number(getComputedStyle(loading.querySelector('.public-loading-backdrop')!).opacity):0,title:Number(getComputedStyle(title).opacity),wash:!!loading&&getComputedStyle(loading,'::before').content!=='none'});
      if(performance.now()<until)requestAnimationFrame(sample);else resolve(frames);
    };
    requestAnimationFrame(sample);
  }));
  const revealedFrames=frames.filter(frame=>frame.cover<.95);
  expect(revealedFrames.length).toBeGreaterThan(10);
  expect(frames.some(frame=>frame.cover>0&&frame.cover<1)).toBe(true);
  expect(frames.every(frame=>!frame.wash)).toBe(true);
  let previousTitle:number|undefined;
  for(const frame of revealedFrames){
    if(previousTitle!==undefined)expect(frame.title).toBeGreaterThanOrEqual(previousTitle-.02);
    previousTitle=frame.title;
  }
  expect(revealedFrames.at(-1)?.title).toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
});

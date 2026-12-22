import { expect, test } from '@playwright/test';

async function ready(page: import('@playwright/test').Page) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
}

test('booklet reading groups replay on scroll and keyboard focus stays immediate', async ({page}) => {
  await page.goto('/about'); await ready(page);
  const guideline=page.locator('.about-guideline').last();
  await expect(guideline).toHaveCSS('opacity','0');
  await guideline.scrollIntoViewIfNeeded();
  await expect(guideline).not.toHaveClass(/is-booklet-hidden/);
  await expect(guideline).toHaveCSS('opacity','1');
  await page.locator('.site-header').scrollIntoViewIfNeeded();
  await expect(guideline).toHaveClass(/is-booklet-hidden/);
  await expect(guideline).toHaveCSS('opacity','0');
  await guideline.scrollIntoViewIfNeeded();
  await expect(guideline).not.toHaveClass(/is-booklet-hidden/);
  await expect(guideline).toHaveCSS('opacity','1');
  const notice=page.getByRole('link',{name:'查看首頁公告 →',exact:true});
  await notice.focus();
  await expect(notice).toBeFocused();
  await expect(notice).toHaveCSS('opacity','1');
  await expect(notice).toHaveCSS('transition-duration','0s');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.booklet-reveal')).toHaveCount(0);
  await expect(page.locator('.is-booklet-hidden')).toHaveCount(0);
  await expect(notice).toBeFocused();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(page.locator('.about-guideline').first()).toHaveClass(/booklet-reveal/);
});

test('mobile menu uses smooth native category anchors, replays reveals, and scrolling sends no extra requests', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  let reads=0;
  const category=(id:string,name:string)=>({id,name,items:Array.from({length:8},(_,i)=>({id:`${id}-${i}`,categoryId:id,name:`合成品項 ${id} ${i+1}`,description:'合成長文字，確認分類定位與完整內容。',price:i===0?0:200000+i*10000,unitLabel:'份／每次',imageId:id==='tea'&&i===0?'synthetic-menu-photo':null,isActive:i!==1,isLimited:i===0,isRecommended:i===0}))});
  await page.route('**/api/media/synthetic-menu-photo',route=>route.fulfill({path:'public/design/tea.webp',contentType:'image/webp'}));
  await page.route('**/api/public/menu',route=>{reads++;return route.fulfill({json:{data:{categories:[category('tea','合成飲品茶點'),category('service','合成服務項目')]}}});});
  await page.goto('/menu');
  await expect(page.locator('.public-experience-content.is-unveiling .menu-night[data-ready=false] .menu-night-categories')).toHaveCSS('opacity','0');
  await ready(page);
  const baseline=reads;
  await expect(page.locator('.menu-night-item')).toHaveCount(16);
  await expect(page.locator('.menu-night-item img')).toHaveCount(1);
  await expect(page.locator('#category-tea .menu-night-item').first()).toContainText('0 Gil');
  await expect(page.locator('#category-tea .menu-night-item').first()).toContainText('限定');
  await expect(page.locator('#category-tea .menu-night-item').first()).toContainText('推薦');
  await expect(page.locator('#category-tea .menu-night-item').nth(1)).toContainText('暫停供應');
  const firstService=page.locator('#category-service .menu-night-item').first();
  await expect(firstService).toHaveCSS('opacity','0');
  await page.getByRole('link',{name:'合成服務項目',exact:true}).press('Enter');
  await expect(page).toHaveURL(/#category-service$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(firstService).toHaveClass(/is-menu-visible/);
  await expect.poll(()=>firstService.evaluate(el=>el.getAnimations().some(animation=>animation.effect?.getTiming().duration===550))).toBe(true);
  await expect(firstService).toHaveCSS('opacity','1');
  await expect(page.getByRole('link',{name:'合成服務項目',exact:true})).toHaveAttribute('aria-current','location');
  await expect(page.locator('#category-service')).toContainText('份／每次');
  await page.locator('#category-service .menu-night-item').last().scrollIntoViewIfNeeded();
  await expect(page.locator('#category-service .menu-night-item').last()).toHaveClass(/is-menu-visible/);
  await page.locator('.site-header').scrollIntoViewIfNeeded();
  await expect(firstService).toHaveCSS('opacity','0');
  await expect(page.getByRole('link',{name:'合成飲品茶點',exact:true})).toHaveAttribute('aria-current','location');
  await firstService.scrollIntoViewIfNeeded();
  await expect(firstService).toHaveClass(/is-menu-visible/);
  await expect.poll(()=>firstService.evaluate(el=>el.getAnimations().some(animation=>animation.effect?.getTiming().duration===550))).toBe(true);
  await expect(firstService).toHaveCSS('opacity','1');
  expect(reads).toBe(baseline);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:320,height:568});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.menu-reveal')).toHaveCount(0);
  await page.getByRole('link',{name:'合成飲品茶點',exact:true}).press('Enter');
  await expect(page).toHaveURL(/#category-tea$/);
  expect(reads).toBe(baseline);
  expect(await page.locator('#category-tea > h2').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await expect(firstService).toHaveCSS('opacity','1');
});

test('dynamic ranking boards and tied places reveal as groups without new reads or changing values', async ({page}) => {
  let guestReads=0,staffReads=0;
  await page.route('**/api/public/rankings',route=>{guestReads++;return route.fulfill({json:{data:{month:'2026-12',entries:[1,2,2,2,5,6].map((rank,i)=>({rank,characterName:`合成客人 ${i+1}`,server:'鳳凰',amount:600000-i*10000}))}}});});
  await page.route('**/api/public/rankings/staff',route=>{staffReads++;return route.fulfill({json:{data:{month:'2026-12',entries:[1,2,3,4,5].map((rank,i)=>({rank,staffId:`staff-${i}`,nickname:`合成店員 ${i+1}`,imageId:null}))}}});});
  await page.goto('/rankings');
  const enteringBoard=page.locator('.public-experience-content.is-unveiling .ranking-night[data-ready=false]');
  await expect(enteringBoard.locator('.podium-place-1')).toHaveCSS('opacity','0');
  await expect(enteringBoard.locator('.podium-place-2')).toHaveCSS('opacity','0');
  await expect(enteringBoard.locator('.ranking-list')).toHaveCSS('opacity','0');
  await ready(page);
  const guests=guestReads;
  await expect(page.locator('.ranking-night')).toHaveAttribute('data-ready','true');
  await expect(page.locator('.podium-place-1')).toHaveCSS('animation-name','rank-plaque-in');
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
  await expect(page.locator('.ranking-night')).toHaveAttribute('data-ready','true');
  await expect(page.locator('.podium-place-1')).toHaveCSS('animation-name','rank-plaque-in');
  const staff=staffReads;
  await page.locator('.ranking-list > li').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.ranking-list > li').last()).toHaveClass(/is-revealed/);
  expect(staffReads).toBe(staff);
  await expect(page.locator('.rank-value')).toHaveCount(0);
  // Existing full-screen data loading returns focus to main.
  await expect(page.locator('main')).toBeFocused();
});


test('initial sweep hands off to the booklet title without a second brightness wash', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/about');
  const frames=await page.evaluate(()=>new Promise<{cover:number;title:number;wash:boolean}[]>(resolve=>{
    const frames:{cover:number;title:number;wash:boolean}[]=[];
    const until=performance.now()+4200;
    const sample=()=>{
      const title=document.querySelector('.about-booklet-opening h1');
      const loading=document.querySelector('.public-loading');
      if(title)frames.push({cover:loading?1:0,title:Number(getComputedStyle(title).opacity),wash:!!loading&&getComputedStyle(loading,'::before').content!=='none'});
      if(performance.now()<until)requestAnimationFrame(sample);else resolve(frames);
    };
    requestAnimationFrame(sample);
  }));
  const revealedFrames=frames.filter(frame=>frame.cover<.95);
  expect(revealedFrames.length).toBeGreaterThan(10);
  expect(frames.some(frame=>frame.cover===1)).toBe(true);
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

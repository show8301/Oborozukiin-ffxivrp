import {expect,test} from '@playwright/test';

const longIntro=Array.from({length:8},(_,i)=>`合成介紹第${i+1}段。這是用來檢查長篇介紹的本機測試資料，完整內容應自然延伸到照片下方，不裁切、不另開內部捲動框。`).join('\n\n');
const people=Array.from({length:14},(_,i)=>({
 id:`trial-${i}`,nickname:i===0?'長文測試':`測試店員${i+1}`,characterName:'合成角色名稱',position:'PART_TIME',
 introduction:i===0?longIntro:'合成短篇介紹。',keywords:['溫和','善於傾聽'],services:['合成服務'],rpLevels:['LIGHT','MEDIUM'],offerings:['OUTING'],
 avatarId:i===1?null:'trial-photo',photoIds:i===0?['trial-photo','trial-photo-2']:[],
 personalServices:i===0?Array.from({length:6},(_,j)=>({id:`s${j}`,name:`合成服務${j+1}：較長的名稱需要完整換行並保留金額與單位`,price:150000,unitLabel:'每場／一節'})):[],
}));

async function fixture(page:import('@playwright/test').Page){
 let reads=0;
 await page.route('**/api/public/staff',route=>{reads++;return route.fulfill({json:{data:{PART_TIME:people}}});});
 await page.route('**/api/media/*',route=>route.fulfill({path:'public/design/staff-a.webp',contentType:'image/webp'}));
 await page.goto('/staff');
 await expect(page.locator('.public-loading')).toHaveCount(0,{timeout:12000});
 await expect(page.locator('#person-name')).toHaveText('長文測試');
 return ()=>reads;
}

test('staff reading layout retains long content, natural photos and complete prices across desktop and phones',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 const reads=await fixture(page),baseline=reads();
 await expect(page.locator('.staff-scroll-stage')).not.toHaveAttribute('data-opening');
 await expect(page.locator('.staff-service-list li')).toHaveCount(6);
 await expect(page.locator('.person-copy')).toContainText(longIntro);
 for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  const photo=page.locator('.person-photo');
  expect(await photo.evaluate(el=>{const img=el as HTMLImageElement;return Math.abs(img.clientWidth/img.clientHeight-img.naturalWidth/img.naturalHeight)<.03;})).toBe(true);
  expect(await page.locator('.staff-service-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 }
 await page.getByRole('button',{name:'選擇店員',exact:true}).press('Enter');
 await page.locator('.name-plaque').nth(1).press('Enter');
 await expect(page.locator('#person-name')).toHaveText('測試店員2');
 await expect(page.getByRole('button',{name:'選擇店員',exact:true})).toBeFocused();
 await expect(page.locator('.photo-empty')).toHaveText('尚無形象照');
 await expect(page.locator('.staff-service-empty')).toContainText('目前沒有公開的個人服務。');
 expect(reads()).toBe(baseline);
});

test('staff switch reserves layout for the existing 1.2 second roll and mobile picker keeps keyboard escape',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 const reads=await fixture(page),baseline=reads();
 const stage=page.locator('.staff-scroll-stage');
 await expect(stage).not.toHaveAttribute('data-switching','true');
 const height=await stage.evaluate(el=>el.getBoundingClientRect().height);
 const rosterTop=await page.locator('.desktop-roster').evaluate(el=>el.getBoundingClientRect().top);
 await page.locator('.desktop-roster .ema').nth(1).click();
 await expect(stage).toHaveAttribute('data-switching','true');
 await page.waitForTimeout(650);
 expect(Math.abs((await stage.evaluate(el=>el.getBoundingClientRect().height))-height)).toBeLessThan(2);
 expect(Math.abs((await page.locator('.desktop-roster').evaluate(el=>el.getBoundingClientRect().top))-rosterTop)).toBeLessThan(2);
 await expect(stage).not.toHaveAttribute('data-switching','true');
 await expect(page.locator('#person-name')).toHaveText('測試店員2');
 expect(await stage.evaluate(el=>el.style.height)).toBe('');
 await page.setViewportSize({width:390,height:844});
 const picker=page.getByRole('button',{name:'選擇店員',exact:true});
 await picker.press('Enter');
 await expect(page.locator('#mobile-roster')).toHaveAttribute('aria-hidden','false');
 await page.keyboard.press('Escape');
 await expect(picker).toBeFocused();
 await expect(page.locator('#mobile-roster')).toHaveAttribute('aria-hidden','true');
 expect(reads()).toBe(baseline);
});

for(const width of [1440,390]) test(`staff entrance opens after the cover leaves and replays on page return (${width}px)`,async({page})=>{
 await page.setViewportSize({width,height:844});
 const reads=await fixture(page),baseline=reads();
 const stage=page.locator('.staff-scroll-stage'),window=page.locator('.staff-scroll-window');
 await expect(stage).toHaveAttribute('data-opening','opening');
 const albumTop=await page.locator('.staff-album').evaluate(el=>el.getBoundingClientRect().top);
 await page.waitForTimeout(150);
 const heights=await window.evaluate(el=>({visible:el.getBoundingClientRect().height,natural:el.querySelector('.person-top')!.getBoundingClientRect().height}));
 expect(heights.visible).toBeGreaterThan(58);
 expect(heights.visible).toBeLessThan(heights.natural);
 expect(Math.abs((await page.locator('.staff-album').evaluate(el=>el.getBoundingClientRect().top))-albumTop)).toBeLessThan(2);
 await expect(stage).not.toHaveAttribute('data-opening');
 expect(await stage.evaluate(el=>el.style.height)).toBe('');
 expect(reads()).toBe(baseline);
 if(width<768) await page.getByRole('button',{name:'選單',exact:true}).click();
 await page.getByRole('link',{name:'關於本院',exact:true}).click();
 await expect(page.locator('.about-booklet')).toHaveCount(1);
 await expect(page.locator('.public-loading')).toHaveCount(0);
 if(width<768) await page.getByRole('button',{name:'選單',exact:true}).click();
 await page.getByRole('link',{name:'店員介紹',exact:true}).click();
 await expect(stage).toHaveAttribute('data-opening','waiting');
 await expect(window).toHaveCSS('opacity','0');
 await expect(page.locator('.public-loading')).toHaveCount(0);
 await expect(stage).toHaveAttribute('data-opening','opening');
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(stage).not.toHaveAttribute('data-opening');
 await expect(stage).toHaveAttribute('aria-busy','false');
 await expect(window).toHaveCSS('opacity','1');
});

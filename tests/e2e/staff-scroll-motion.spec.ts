import { expect, test, type Page } from '@playwright/test';

const people = [
  {id:'motion-short',nickname:'合成短介店員',characterName:'Synthetic Short',position:'PART_TIME',introduction:'僅供動畫測試的短介紹。',keywords:['耐心'],rpLevels:['LIGHT'],services:[],offerings:['PHOTO_SIGNED'],personalServices:[{id:'service-a',name:'合成個人服務',price:350000,unitLabel:'次'}],avatarId:'motion-avatar',photoIds:['motion-album']},
  {id:'motion-long',nickname:'合成長介店員',characterName:'Synthetic Long',position:'PART_TIME',introduction:Array.from({length:9},(_,i)=>`第 ${i+1} 段：合成長介紹，確認完整內容保留且依自然高度展開。`).join('\n'),keywords:['溫和','健談'],rpLevels:['LIGHT','MEDIUM','HEAVY'],services:[],offerings:['PHOTO_UNSIGNED','OUTING'],personalServices:Array.from({length:6},(_,i)=>({id:`service-${i}`,name:`合成長名稱個人服務 ${i+1}`,price:200000+i*10000,unitLabel:'張／每次'})),avatarId:'motion-avatar',photoIds:['motion-album','motion-album-2']},
  {id:'motion-empty',nickname:'合成缺圖店員',characterName:'Synthetic Empty',position:'PART_TIME',introduction:'',keywords:[],rpLevels:[],services:[],offerings:[],personalServices:[],avatarId:null,photoIds:[]},
];
async function setup(page: Page) {
  let reads=0;
  await page.route('**/api/public/staff', route => { reads++; return route.fulfill({json:{data:{PART_TIME:people}}}); });
  await page.route('**/api/media/motion-*', async route => {
    const response=await page.request.get('/design/staff-a.webp');
    await route.fulfill({body:await response.body(),contentType:'image/webp'});
  });
  await page.goto('/staff');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await expect.poll(() => page.locator('.staff-scroll-stage').evaluate(el=>el.getAnimations().filter(a=>a.playState==='running').length)).toBe(0);
  return () => reads;
}
const choose=(page:Page,name:string)=>page.locator('.desktop-roster').getByTitle(name,{exact:true});

test('roll keeps roster/album fixed, settles height, preserves data and sends no extra API reads', async ({page}) => {
  const reads=await setup(page), initialReads=reads();
  const stage=page.locator('.staff-scroll-stage'), album=page.locator('.staff-album'), roster=page.locator('.desktop-roster');
  const oldHeight=(await stage.boundingBox())!.height, albumY=(await album.boundingBox())!.y, rosterY=(await roster.boundingBox())!.y;
  const switchStarted=Date.now();
  await choose(page,'合成長介店員').click();
  await expect(stage).toHaveAttribute('aria-busy','true');
  expect((await stage.boundingBox())!.height).toBeCloseTo(oldHeight,0);
  expect((await album.boundingBox())!.y).toBeCloseTo(albumY,0);
  expect((await roster.boundingBox())!.y).toBeCloseTo(rosterY,0);
  await expect(stage).toHaveAttribute('aria-busy','false');
  expect(Date.now()-switchStarted).toBeGreaterThanOrEqual(1100);
  expect(Date.now()-switchStarted).toBeLessThan(3500);
  await expect(page.locator('#person-name')).toHaveText('合成長介店員');
  await expect(page.locator('.person-copy')).toContainText('第 9 段');
  await expect(page.locator('.staff-service-list li')).toHaveCount(6);
  expect((await stage.boundingBox())!.height).toBeGreaterThan(oldHeight);
  expect((await roster.boundingBox())!.y).toBeCloseTo(rosterY,0);
  await expect(choose(page,'合成長介店員')).toBeFocused();
  expect(reads()).toBe(initialReads);
  await choose(page,'合成缺圖店員').click();
  await expect(stage).toHaveAttribute('aria-busy','false');
  await expect(page.locator('.person-top')).toContainText('目前沒有公開的個人服務。');
  await expect(page.locator('.person-top')).toContainText('尚無形象照');
  await expect(stage).not.toHaveAttribute('style');
});

test('rapid selections, resize, navigation and reduced motion cannot strand a rolled/hidden profile', async ({page}) => {
  await setup(page);
  await choose(page,'合成長介店員').click();
  await choose(page,'合成缺圖店員').click();
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#person-name')).toHaveText('合成缺圖店員');
  await choose(page,'合成長介店員').click();
  await expect(page.locator('#person-name')).toHaveText('合成長介店員');
  await choose(page,'合成短介店員').click();
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#person-name')).toHaveText('合成短介店員');
  await choose(page,'合成長介店員').click();
  await page.setViewportSize({width:1000,height:900});
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#person-name')).toHaveText('合成長介店員');
  await choose(page,'合成短介店員').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#person-name')).toHaveText('合成短介店員');
  await expect(page.locator('.person-top')).not.toHaveAttribute('inert');
  await expect(page.locator('.staff-scroll-stage')).not.toHaveAttribute('style');
  await choose(page,'合成長介店員').press('Enter');
  await expect(page.locator('#person-name')).toHaveText('合成長介店員');
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1440,height:900});
  await choose(page,'合成缺圖店員').click();
  await page.getByRole('link',{name:'關於本院',exact:true}).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
});

test('mobile keeps the original roll picker, keyboard return, full services and reduced-motion display', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const reads=await setup(page), initialReads=reads();
  const picker=page.getByRole('button',{name:'選擇店員',exact:true});
  await picker.click();
  await expect(page.getByRole('button',{name:'收起名單',exact:true})).toHaveAttribute('aria-expanded','true');
  await page.locator('#mobile-roster').getByRole('button',{name:'合成長介店員',exact:true}).click();
  await expect(picker).toBeFocused();
  await expect(picker).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#person-name')).toHaveText('合成長介店員');
  await expect(page.locator('.staff-service-list li')).toHaveCount(6);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(reads()).toBe(initialReads);
  await page.emulateMedia({reducedMotion:'reduce'});
  await picker.click();
  await page.locator('#mobile-roster').getByRole('button',{name:'合成缺圖店員',exact:true}).press('Enter');
  await expect(page.locator('#person-name')).toHaveText('合成缺圖店員');
  await expect(picker).toBeFocused();
  await expect(page.locator('.staff-scroll-stage')).toHaveAttribute('aria-busy','false');
  await page.setViewportSize({width:320,height:568});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

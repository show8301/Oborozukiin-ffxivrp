import { expect, test } from '@playwright/test';

const preview='/about';

test('booklet preserves all reading groups on desktop and narrow phones; native anchors and focus work', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(preview);
  await expect(page.locator('.public-loading')).toHaveCount(0);
  await expect(page.locator('.about-booklet h1')).toHaveText('關於本院');
  await expect(page.locator('.about-story-copy > p')).toHaveCount(9);
  await expect(page.locator('.about-guideline')).toHaveCount(5);
  await expect(page.locator('.about-guideline li')).toHaveCount(17);
  for(const width of [1440,390,320]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole('navigation',{name:'本頁段落'}).getByRole('link',{name:'入店須知',exact:true}).click();
    await expect(page.locator('#guidelines')).toBeFocused();
    expect(await page.locator('#guidelines').evaluate(e=>e.getBoundingClientRect().top-document.querySelector('.header-inner')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Home');
    await page.locator('.about-booklet-opening a').first().focus();
    await expect(page.locator('.about-booklet-opening a').first()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('navigation',{name:'本頁段落'}).getByRole('link',{name:'入店須知',exact:true})).toBeFocused();
  }
});

test('native scrolling replays reading groups; reduce motion reveals everything without new API reads', async ({page}) => {
  let reads=0;
  page.on('request',request=>{if(request.url().includes('/api/'))reads++;});
  await page.goto(preview);
  await expect(page.locator('.public-loading')).toHaveCount(0,{timeout:10000});
  const heading=page.locator('#about-guidelines-title');
  await heading.scrollIntoViewIfNeeded();
  await expect(heading).not.toHaveClass(/is-booklet-hidden/);
  await page.locator('.about-booklet-opening').scrollIntoViewIfNeeded();
  await expect(heading).toHaveClass(/is-booklet-hidden/);
  await heading.scrollIntoViewIfNeeded();
  await expect(heading).not.toHaveClass(/is-booklet-hidden/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(page.locator('.is-booklet-hidden')).toHaveCount(0);
  expect(reads).toBe(0);
});

test('Escape cancels a closing door before navigation and restores its trigger', async ({page}) => {
  await page.clock.install();
  await page.goto(preview); await page.clock.runFor(4300);
  await page.getByRole('link',{name:'首頁',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'讀取中',exact:true})).toHaveCount(1);
  await page.keyboard.press('Escape'); await page.clock.runFor(500);
  await expect(page.locator('.about-booklet')).toHaveCount(1);
  await expect(page.locator('.public-loading')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'首頁',exact:true})).toBeFocused();
});

test('mobile menu remains in place until the closing door covers the outgoing page', async ({page}) => {
  await page.setViewportSize({width:390,height:844}); await page.clock.install();
  await page.goto(preview); await page.clock.runFor(4300);
  await page.getByRole('button',{name:'選單',exact:true}).click();
  await page.getByRole('link',{name:'首頁',exact:true}).click();
  await page.clock.runFor(100);
  await expect(page.locator('.site-nav.is-open')).toHaveCount(1);
  await expect(page.locator('.about-booklet')).toHaveCount(1);
  await page.clock.runFor(350);
  await page.locator('.public-loading.is-page:not(.is-door-closed) .paper-door-panels>span').first().dispatchEvent('animationend',{animationName:'paper-door-close-left'});
  await page.clock.runFor(650);
  await expect(page.locator('.public-loading')).toHaveCount(0);
  await expect(page.locator('.site-nav.is-open')).toHaveCount(0);
  await expect(page.locator('#home-title')).toHaveCount(1);
});


test('native anchor navigation has intermediate scroll positions, reveals its destination and allows manual interruption', async ({page}) => {
  await page.goto(preview); await expect(page.locator('.public-loading')).toHaveCount(0,{timeout:10000});
  await page.getByRole('navigation',{name:'本頁段落'}).getByRole('link',{name:'入店須知',exact:true}).click();
  const positions=await page.evaluate(()=>new Promise<number[]>(resolve=>{
    const result:number[]=[];const end=performance.now()+1400;
    const sample=()=>{result.push(scrollY);if(performance.now()<end)requestAnimationFrame(sample);else resolve(result);};requestAnimationFrame(sample);
  }));
  expect(new Set(positions.map(Math.round)).size).toBeGreaterThan(3);
  await expect(page.locator('#about-guidelines-title')).toHaveCSS('opacity','1');
  await expect(page.locator('#guidelines')).toBeFocused();
  const previous=await page.evaluate(()=>scrollY);
  await page.mouse.wheel(0,-260); await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(previous);
  expect(await page.evaluate(()=>document.body.style.overflow)).toBe('');
});

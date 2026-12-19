import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
const profile={id:'synthetic-editor',characterName:'合成編輯測試',nickname:'合成編輯測試',position:'SERVER',employmentStatus:'ACTIVE',isPublic:false,sortOrder:0,version:1,introduction:'保留介紹',keywords:[],services:[],rpLevels:[],avatarId:null,photoIds:[],offerings:[],personalServices:[]};
async function setup(page:Page) {
  await page.route('**/api/auth/me',r=>r.fulfill({json:{data:{id:'synthetic-editor-user',username:'合成編輯測試',roles:['ADMIN','STAFF'],staffId:profile.id,mustChangePassword:false,expiresAt:Date.now()+86400000}}}));
  await page.route('**/api/admin/users',r=>r.fulfill({json:{data:[]}}));
  await page.route('**/api/admin/staff',r=>r.fulfill({json:{data:[profile]}}));
  await page.route('**/api/staff-portal/profile',r=>r.fulfill({json:{data:profile}}));
  await page.route('**/api/admin/menu',r=>r.fulfill({json:{data:{categories:[{id:'cat',name:'合成分類',version:1,sortOrder:0}],items:[]}}}));
}
async function file(page:Page,width=800,height=600) {
  const bytes=await page.evaluate(async({width,height})=>{
    const c=document.createElement('canvas');c.width=width;c.height=height;const x=c.getContext('2d')!;
    x.fillStyle='#f00';x.fillRect(0,0,width/2,height/2);x.fillStyle='#00f';x.fillRect(width/2,0,width/2,height/2);
    x.fillStyle='#0f0';x.fillRect(0,height/2,width/2,height/2);x.fillStyle='#ff0';x.fillRect(width/2,height/2,width/2,height/2);
    const b=await new Promise<Blob|null>(r=>c.toBlob(r,'image/png'));return Array.from(new Uint8Array(await b!.arrayBuffer()));
  },{width,height});
  return {name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(bytes)};
}
test('free crop, arbitrary rotation, zoom, reset, cancel and explicit save boundary',async({page})=>{
  await setup(page);let uploads=0;page.on('request',r=>{if(r.method()!=='GET'&&r.url().includes('/api/'))uploads++;});
  await page.goto('/admin/menu');await page.getByRole('button',{name:'新增商品／服務',exact:true}).click();
  await page.getByLabel('簡介',{exact:true}).fill('保留表單');const input=page.getByLabel('選擇商品圖片',{exact:true});
  await input.setInputFiles(await file(page));const editor=page.getByRole('dialog',{name:'編輯圖片',exact:true});
  const done=editor.getByRole('button',{name:'完成圖片編輯',exact:true});await expect(done).toBeEnabled();
  await expect(editor.getByRole('button',{name:'取消圖片編輯'})).toBeFocused();
  const beforeSide=await editor.locator('.advanced-cropper-rectangle-stencil').boundingBox();
  const side=await editor.locator('.advanced-cropper-simple-handler-wrapper--east:not(.advanced-cropper-simple-handler-wrapper--north):not(.advanced-cropper-simple-handler-wrapper--south)').boundingBox();
  await page.mouse.move(side!.x+side!.width/2,side!.y+side!.height/2);await page.mouse.down();await page.mouse.move(side!.x+side!.width/2-60,side!.y+side!.height/2,{steps:4});await page.mouse.up();
  const afterSide=await editor.locator('.advanced-cropper-rectangle-stencil').boundingBox();expect(afterSide!.width).toBeLessThan(beforeSide!.width);expect(Math.abs(afterSide!.height-beforeSide!.height)).toBeLessThan(2);
  await editor.getByRole('button',{name:'重設完整原圖'}).click();
  await editor.getByLabel('角度（度）',{exact:true}).fill('23');await expect(done).toBeDisabled();
  // Pointer resize is deliberately free-ratio: drag each corner inward until inside the rotated image.
  for(const [position,dx,dy] of [['west-north',160,115],['east-south',-160,-115]] as const){
    const box=await editor.locator('.advanced-cropper-simple-handler-wrapper--'+position).boundingBox();expect(box).toBeTruthy();
    await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2);await page.mouse.down();await page.mouse.move(box!.x+box!.width/2+dx,box!.y+box!.height/2+dy,{steps:8});await page.mouse.up();
  }
  const stencil=await editor.locator('.advanced-cropper-rectangle-stencil').boundingBox(), area=await editor.locator('.image-editor-cropper').boundingBox();
  await page.mouse.move(stencil!.x+stencil!.width/2,stencil!.y+stencil!.height/2);await page.mouse.down();await page.mouse.move(area!.x+area!.width/2,area!.y+area!.height/2,{steps:8});await page.mouse.up();
  await editor.screenshot({path:'.wrangler/image-editor/drag.png'});
  await expect(done).toBeEnabled();
  await editor.getByLabel('縮放構圖',{exact:true}).fill('1.3');await expect(done).toBeEnabled();
  const visibleCrop=await editor.locator('.advanced-cropper-rectangle-stencil').screenshot();
  await done.click();await expect(editor).toHaveCount(0);const preview=page.getByAltText('待儲存商品圖片',{exact:true});await expect(preview).toBeVisible();
  const dimensions=await preview.evaluate(async(el)=>{const i=el as HTMLImageElement;await i.decode();return [i.naturalWidth,i.naturalHeight];});expect(dimensions[0]).toBeLessThan(800);expect(dimensions[1]).toBeLessThan(600);
  const sampleDifference=await preview.evaluate(async(el,bytes)=>{
    const output=await createImageBitmap(await(await fetch((el as HTMLImageElement).src)).blob());
    const visible=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
    const samples=(image:ImageBitmap)=>{const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const x=c.getContext('2d')!;x.drawImage(image,0,0);return [0.2,0.4,0.6,0.8].flatMap(a=>[0.2,0.4,0.6,0.8].flatMap(b=>Array.from(x.getImageData(Math.floor(a*c.width),Math.floor(b*c.height),1,1).data)));};
    const a=samples(output),b=samples(visible);output.close();visible.close();// WebP chroma interpolation differs at quadrant edges; compare geometry via colour classes and mean error.
    return {sameColours:a.every((v,i)=>(v>=128)===(b[i]!>=128)),meanError:a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]!),0)/a.length};
  },Array.from(visibleCrop));expect(sampleDifference.sameColours).toBe(true);expect(sampleDifference.meanError).toBeLessThan(5);
  const old=await preview.getAttribute('src');
  await input.setInputFiles(await file(page,401,301));await expect(done).toBeEnabled();await page.keyboard.press('Escape');await expect(preview).toHaveAttribute('src',old!);await expect(page.getByLabel('簡介',{exact:true})).toHaveValue('保留表單');
  await input.setInputFiles(await file(page,401,301));await expect(done).toBeEnabled();await editor.getByLabel('角度（度）',{exact:true}).fill('-180');await editor.getByRole('button',{name:'重設完整原圖'}).click();await done.click();
  await expect(preview).not.toHaveAttribute('src',old!);expect(await preview.evaluate(async el=>{const i=el as HTMLImageElement;await i.decode();return [i.naturalWidth,i.naturalHeight];})).toEqual([401,301]);
  expect(uploads).toBe(0);
  await page.getByLabel('商品名稱',{exact:true}).fill('合成編輯測試');
  await page.route('**/api/admin/menu/items',r=>r.fulfill({status:201,json:{data:{id:r.request().postDataJSON().id,version:1,imageId:null}}}));
  let uploaded=false;
  await page.route('**/api/admin/menu/items/*/image',r=>{uploaded=true;expect(r.request().headers()['content-type']).toBe('image/webp');expect(r.request().headers()['idempotency-key']).toBeTruthy();return r.fulfill({status:204});});
  await page.getByRole('button',{name:'儲存商品',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);expect(uploaded).toBe(true);expect(uploads).toBe(2);
});
test('staff avatar and album entrances, mobile focus, cancel, error and pending preservation',async({page})=>{
  await setup(page);await page.setViewportSize({width:390,height:844});let writes=0;page.on('request',r=>{if(r.url().includes('/api/')&&r.method()!=='GET')writes++;});
  for(const path of ['/staff-portal','/admin/staff']) {
    await page.goto(path);if(path.includes('admin'))await page.getByRole('button',{name:'編輯 合成編輯測試',exact:true}).click();
    const image=await file(page,2,2);await page.getByLabel('選擇形象照',{exact:true}).setInputFiles(image);
    const editor=page.getByRole('dialog',{name:'編輯圖片',exact:true});await expect(editor.getByRole('button',{name:'完成圖片編輯'})).toBeEnabled();
    for(let i=0;i<12;i++){await page.keyboard.press('Tab');expect(await editor.evaluate(e=>e.contains(document.activeElement))).toBe(true);}
    expect(await editor.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    await editor.screenshot({path:'.wrangler/image-editor/mobile-'+(path.includes('admin')?'admin':'own')+'.png'});
    await editor.getByRole('button',{name:'完成圖片編輯'}).click();await expect(page.getByAltText('待儲存形象照')).toBeVisible();
    const old=await page.getByAltText('待儲存形象照').getAttribute('src');
    await page.getByLabel(/^新增相簿照片/).setInputFiles(await file(page));await expect(editor.getByRole('button',{name:'完成圖片編輯'})).toBeEnabled();await editor.getByRole('button',{name:'完成圖片編輯'}).click();await expect(page.getByAltText(/^待儲存相簿照片/)).toHaveCount(1);
    await page.getByLabel('選擇形象照',{exact:true}).setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('broken')});await expect(editor.getByRole('alert')).toContainText('格式異常');await page.keyboard.press('Escape');
    await expect(page.getByAltText('待儲存形象照')).toHaveAttribute('src',old!);await expect(page.getByAltText(/^待儲存相簿照片/)).toHaveCount(1);
    await page.getByLabel('選擇形象照',{exact:true}).setInputFiles(image);await expect(editor.getByRole('button',{name:'完成圖片編輯'})).toBeEnabled();
    await page.evaluate(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await editor.getByRole('button',{name:'完成圖片編輯'}).click();await expect(editor.getByRole('alert')).toContainText('瀏覽器無法處理圖片');
    await editor.getByRole('button',{name:'取消圖片編輯'}).click();await expect(page.getByAltText('待儲存形象照')).toHaveAttribute('src',old!);await expect(page.getByAltText(/^待儲存相簿照片/)).toHaveCount(1);

  }
  expect(writes).toBe(0);
});
test('reselecting while a preview is pending discards stale work',async({page})=>{
  await setup(page);await page.goto('/staff-portal');await page.getByRole('textbox',{name:'個人介紹',exact:true}).fill('換圖仍保留文字');
  const first=await file(page),second=await file(page,401,301);
  await page.evaluate(()=>{
    const native=HTMLCanvasElement.prototype.toBlob;let first=true;
    HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){
      if(first){first=false;native.call(this,blob=>{(window as Window & {releaseEditorPreview?:()=>void}).releaseEditorPreview=()=>callback(blob);},type,quality);}
      else native.call(this,callback,type,quality);
    };
  });
  const input=page.getByLabel('選擇形象照',{exact:true});await input.setInputFiles(first);
  await expect.poll(()=>page.evaluate(()=>Boolean((window as Window & {releaseEditorPreview?:()=>void}).releaseEditorPreview))).toBe(true);
  await input.setInputFiles(second);await page.getByRole('button',{name:'完成圖片編輯',exact:true}).click();
  const preview=page.getByAltText('待儲存形象照');await expect(preview).toBeVisible();
  await page.evaluate(()=>(window as Window & {releaseEditorPreview?:()=>void}).releaseEditorPreview?.());
  expect(await preview.evaluate(async e=>{const i=e as HTMLImageElement;await i.decode();return [i.naturalWidth,i.naturalHeight];})).toEqual([401,301]);
  await expect(preview).toHaveCount(1);await expect(page.getByRole('textbox',{name:'個人介紹',exact:true})).toHaveValue('換圖仍保留文字');
});

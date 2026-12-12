import console from 'node:console';
import { runCanvasCase } from './canvas-case.mjs';
import { Buffer } from 'node:buffer';
import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium, webkit } from '@playwright/test';
const root = '.wrangler/canvas-pbkdf2/';
await mkdir(root, { recursive: true });
const code = await build({ entryPoints: ['src/client/features/staff/prepare-image.ts'], bundle: true, write: false, format: 'iife', globalName: 'CanvasPreparation' });
const reports = [];
for (const [engine, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser;
  try { browser = await launcher.launch(); }
  catch { reports.push({ engine, unavailable: true, reason: 'Browser executable unavailable; not counted as passed' }); continue; }
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: code.outputFiles[0].text });
    for (const [name, width, height, noise, type] of [
      ['tiny', 2, 2, false, 'image/png'], ['scene', 4096, 2048, false, 'image/jpeg'],
      ['dense-a', 1500, 1200, true, 'image/png'], ['dense-b', 1600, 1200, true, 'image/png'],
      ['dense-large', 3000, 2000, true, 'image/jpeg'], ['transparent', 32, 24, false, 'image/png'],
      ['orientation', 200, 100, false, 'image/jpeg'],
      ['webp-source', 64, 48, false, 'image/webp'],
    ]) {
      const result = await page.evaluate(runCanvasCase,{name,width,height,noise,type});
      const { data,...metadata }=result;
      if(data) await writeFile(root+engine+'-'+name+'.webp',Buffer.from(data,'base64'));
      reports.push({engine,...metadata});console.log(JSON.stringify({engine,...metadata}));
      if(engine==='chromium'&&name==='tiny'&&data) await writeFile(root+'tiny-base64.txt',data);
    }
  } finally {await browser.close();}
}
await writeFile(root+'browser-results.json',JSON.stringify(reports,null,2));

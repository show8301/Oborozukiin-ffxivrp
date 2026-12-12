// Loopback-only synthetic browser acceptance page. No app credentials or cloud calls.
import console from 'node:console';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { setTimeout } from 'node:timers';
import { build } from 'esbuild';
const root='.wrangler/canvas-pbkdf2/';
const prepare=await build({entryPoints:['src/client/features/staff/prepare-image.ts'],bundle:true,write:false,format:'iife',globalName:'CanvasPreparation'});
const test=await build({entryPoints:['scripts/staging-validation/canvas-case.mjs'],bundle:true,write:false,format:'iife',globalName:'CanvasCase'});
const cases=[['tiny',2,2,false,'image/png'],['scene',4096,2048,false,'image/jpeg'],['dense-a',1500,1200,true,'image/png'],['dense-b',1600,1200,true,'image/png'],['dense-large',3000,2000,true,'image/jpeg'],['transparent',32,24,false,'image/png'],['orientation',200,100,false,'image/jpeg']];
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>Canvas Safari 合成驗收</title><h1>Canvas 合成驗收</h1><pre id="results">測試執行中…</pre><script>${prepare.outputFiles[0].text}\n${test.outputFiles[0].text}\n(async()=>{const records=[];for(const [name,width,height,noise,type] of ${JSON.stringify(cases)}){const result=await CanvasCase.runCanvasCase({name,width,height,noise,type});records.push(result);document.querySelector('#results').textContent=JSON.stringify(records.map(({data,...r})=>r),null,2);}const response=await fetch('/result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userAgent:navigator.userAgent,records})});document.querySelector('#results').textContent+='\\n'+(response.ok?'驗收結果已保存':'結果保存失敗');})();</script></html>`;
const server=createServer(async(req,res)=>{
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);return;}
  if(req.method==='POST'&&req.url==='/result'&&req.headers.origin==='http://127.0.0.1:4175'){
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>16*1024*1024){res.writeHead(413);res.end();return;}chunks.push(chunk);}
    const report=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    for(const record of report.records){
      if(!cases.some(item=>item[0]===record.name)){res.writeHead(400);res.end();return;}
      if(record.data)await writeFile(root+'safari-'+record.name+'.webp',Buffer.from(record.data,'base64'));
      delete record.data;
    }
    await writeFile(root+'safari-results.json',JSON.stringify(report,null,2));
    console.log(JSON.stringify({safariResults:report.records.map(r=>({name:r.name,error:r.error,bytes:r.bytes,width:r.width,height:r.height}))}));
    res.writeHead(204);res.end();return;
  }
  res.writeHead(404);res.end();
});
server.listen(4175,'127.0.0.1',()=>console.log('Synthetic Canvas acceptance: http://127.0.0.1:4175'));
setTimeout(()=>server.close(),600000).unref();

// Local-only, explicit allowlist export. Never export state, cookies, hashes or secrets.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import console from 'node:console';
const root='.wrangler/canvas-pbkdf2/';
const load=async path=>JSON.parse(await readFile(path,'utf8'));
const target='docs/validation/';
const save=(name,data)=>writeFile(target+name,JSON.stringify(data,null,2)+'\n');
const records=[];
for(const file of ['screen-100000','screen-50000','screen-25000','screen-10000','repeat-25000','repeat-10000','images-10000','cleanup-100000','cleanup-50000','cleanup-25000','cleanup-10000']) {
  const d=await load(root+'cloud/'+file+'.json');
  for(const r of d.records) records.push({batchFile:file,sample:r.sample,operation:r.operation,batch:r.batch,index:r.index,status:r.status,expected:r.expected,passed:r.passed,
    colo:r.ray?.split('-').at(-1),clientElapsedMs:r.clientElapsedMs,errorCode:r.body?.error?.code,platformError:r.body?.platformError});
}
assert.equal(records.length,552);assert.ok(records.every(r=>r.passed));
await save('canvas-pbkdf2-http-2026-12-12.json',{run:'cb-5cd675a2',note:'Client elapsed is wall time, not CPU. Expected HTTP rejections count as passed functional checks.',records});
const cpu=await load(target+'canvas-pbkdf2-cpu-2026-12-12.json');
const stats=a=>{const s=[...a].sort((a,b)=>a-b);return {n:s.length,p50:s[Math.ceil(s.length*.5)-1],p95:s[Math.ceil(s.length*.95)-1],max:s.at(-1),first:a[0]};};
const summaries={};
for(const [key,values] of Object.entries(cpu.groups)) {
  const matched=records.filter(r=>r.sample.startsWith('cb-5cd675a2-'+key+'-'));
  assert.equal(matched.length,values.length,key+' CPU/client sample coverage mismatch');
  summaries[key]=stats(values);
}
await save('canvas-pbkdf2-summary-2026-12-12.json',{run:cpu.run,source:cpu.source,percentileMethod:cpu.percentileMethod,groups:summaries});
await save('canvas-browser-2026-12-12.json',{chromium:await load(root+'browser-results.json'),safari:await load(root+'safari-results.json')});
await save('canvas-pbkdf2-restored-2026-12-12.json',await load(root+'cloud/restored.json'));
const cli=[];
for(const point of ['legacy','100000','50000','25000','10000']) {
  const d=await load(root+'cli-'+point+'.json');
  cli.push({point,results:d.results.map(r=>({action:r.action,accepted:r.accepted,localProcessElapsedMs:r.elapsedMs}))});
}
await save('canvas-pbkdf2-cli-2026-12-12.json',{note:'Nine assertions per policy; accepted=false represents expected policy rejection. Times include CLI/database startup, not Workers CPU.',policies:cli});
console.log(JSON.stringify({http:records.length,expectedOutcomes:records.filter(r=>r.passed).length,cpuGroups:Object.keys(summaries).length,cliPolicies:cli.length}));

import console from 'node:console';
import {readFile,writeFile} from 'node:fs/promises';
const root='.wrangler/staging-validation/';
const probe=JSON.parse(await readFile(root+'probe-results.json','utf8'));
const exercise=JSON.parse(await readFile(root+'exercise-results.json','utf8'));
const auth=JSON.parse(await readFile(root+'auth-results.json','utf8'));
const cleanup=JSON.parse(await readFile(root+'cleanup.json','utf8'));
const restored=JSON.parse(await readFile(root+'restored.json','utf8'));
const counts={};
for(const row of probe.records.filter(r=>r.operation.startsWith('kdf-'))){const x=counts[row.operation]??={};const result=row.body?.platformError??row.body?.error?.code??String(row.status);x[result]=(x[result]??0)+1;}
const sanitized={run:probe.run,date:'2026-12-12',stagingWorker:'oborozuki-staging',kdf:counts,probe:probe.records.map(({operation,index,status,ray,body})=>({operation,index,status,ray,body})),functional:{cases:exercise.results.length,imageCalls:exercise.imageCalls,unexpected:exercise.results.filter(r=>!r.passed).map(r=>r.label),records:exercise.results.map(({label,status,expected,passed,ray,body,cookieAttributes})=>({label,status,expected,passed,ray,body,cookieAttributes}))},auth,cleanup,restored};
await writeFile('docs/validation/2026-12-12-staging-results.json',JSON.stringify(sanitized,null,2)+'\n');
console.log(JSON.stringify({kdf:counts,cases:exercise.results.length,imageCalls:exercise.imageCalls,unexpected:sanitized.functional.unexpected,authCases:auth.length}));

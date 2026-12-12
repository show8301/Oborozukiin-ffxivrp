import {readFile,writeFile,copyFile} from 'node:fs/promises';
const root='.wrangler/staging-validation/';
await copyFile(root+'probe-results.json',root+'probe-first-expiring.json').catch(()=>{});
const state=JSON.parse(await readFile(root+'state.json','utf8'));
state.expires=Date.now()+2*60*60_000;
const config=JSON.parse(await readFile(root+'wrangler.json','utf8'));
config.vars.STAGING_VALIDATION_EXPIRES=String(state.expires);
await writeFile(root+'state.json',JSON.stringify(state),{mode:0o600});
await writeFile(root+'wrangler.json',JSON.stringify(config,null,2));

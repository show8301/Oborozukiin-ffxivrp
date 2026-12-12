// Temporary Staging entry only. Never imported by the ordinary application.
import server from "../index";
import { Hono } from "hono";
import { ApiError,isStagingValidation } from "../http/api";
import type { AppEnv,ApiContext } from "../http/api";
import { hashPassword,verifyPassword,passwordTestIterations,digest } from "../modules/auth/password";
import { validateUploadedImage } from "../modules/media/image";
import { cleanupMedia } from "../modules/media/service";
import { finishLogin,reserveLogin } from "../modules/auth/repository";

type Env=WorkerEnv & {STAGING_VALIDATION_TOKEN:string;STAGING_VALIDATION_EXPIRES:string;KDF_TEST_ITERATIONS:string;
  VALIDATION_RUN:string;VALIDATION_ADMIN:string;VALIDATION_STAFF:string;VALIDATION_USER:string;VALIDATION_PROFILE:string};
const app=new Hono<AppEnv>();
app.all("/__validation/:operation",async c=>{
  if(!isStagingValidation(c))return c.json({error:{code:"NOT_FOUND"}},404);
  if(c.req.method!=="POST")return c.body(null,405,{Allow:"POST"});
  try{return c.json({data:await perform(c,c.env as Env,c.req.param("operation"))});}
  catch(error){return c.json({error:{code:error instanceof ApiError?error.code:error instanceof Error?error.name:"ERROR"}},422);}
});
async function keys(env:Env){
  const {results}=await env.DB.prepare("SELECT username_key FROM users WHERE username_key LIKE ?").bind(env.VALIDATION_RUN+"-%").all<{username_key:string}>();
  const names=[...results.map(row=>row.username_key),...Array.from({length:40},(_,i)=>env.VALIDATION_RUN+"-unknown-"+i)];
  if (names.length > 98) throw new Error("Maintenance batch bound exceeded");
  return Promise.all(names.map(digest));
}
async function clearLimiter(env:Env){
  const accounts=await keys(env),marks=accounts.map(()=>"?").join(",");
  const {results:ips}=await env.DB.prepare(`SELECT DISTINCT ip_key FROM login_attempts WHERE account_key IN (${marks})`).bind(...accounts).all<{ip_key:string}>();
  for(const {ip_key} of ips){
    if(await env.DB.prepare(`SELECT count(*) n FROM login_attempts WHERE ip_key=? AND account_key NOT IN (${marks})`).bind(ip_key,...accounts).first<number>("n"))throw new Error("Foreign limiter rows present");
    await env.DB.prepare("DELETE FROM login_blocks WHERE kind='ip' AND limiter_key=?").bind(ip_key).run();
  }
  await env.DB.prepare(`DELETE FROM login_blocks WHERE kind='account' AND limiter_key IN (${marks})`).bind(...accounts).run();
  await env.DB.prepare(`DELETE FROM login_attempts WHERE account_key IN (${marks})`).bind(...accounts).run();
}
async function perform(c:ApiContext,env:Env,operation:string):Promise<unknown>{
  const point=passwordTestIterations(env.KDF_TEST_ITERATIONS);
  if(!point)throw new Error("Missing candidate");
  const run=env.VALIDATION_RUN,db=env.DB;
  if(operation==="status")return {run,iterations:point,images:false,expires:Number(env.STAGING_VALIDATION_EXPIRES)};
  if(operation==="kdf-create") {const record=await hashPassword("Synthetic1!",point);return {format:record.split("$").slice(0,3).join("$"),created:true};}
  if(["kdf-verify","kdf-wrong","kdf-unknown"].includes(operation)){
    const {hash}=await c.req.json<{hash:string}>();
    return {matched:await verifyPassword(operation==="kdf-wrong"?"WrongPassword1!":"Synthetic1!",operation==="kdf-unknown"?undefined:hash,point)};
  }
  if(operation==="image"){
    const image=await validateUploadedImage(c.req.raw);
    return {bytes:image.bytes.length,width:image.width,height:image.height};
  }
  if(operation==="setup"){
    const data=await c.req.json<{hash:string;adminToken:string;userToken:string}>();
    const format=new RegExp("^pbkdf2-sha256\\$v=1\\$i="+point+"\\$[0-9a-f]{32}\\$[0-9a-f]{64}$");
    if(!format.test(data.hash)||![data.adminToken,data.userToken].every(t=>/^[A-Za-z0-9_-]{43}$/.test(t)))throw new ApiError("VALIDATION_FAILED");
    const now=Date.now();
    await db.batch([
      ...[[env.VALIDATION_STAFF,"admin"],[env.VALIDATION_PROFILE,"staff"]].map(([id,name])=>db.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,?,?,'SERVER',?,?)").bind(id,run+"-"+name,run+"-"+name,now,now)),
      ...[[env.VALIDATION_ADMIN,env.VALIDATION_STAFF,"admin"],[env.VALIDATION_USER,env.VALIDATION_PROFILE,"staff"]].map(([id,staff,name])=>db.prepare("INSERT INTO users(id,username,username_key,password_hash,staff_id,must_change_password,created_at,updated_at) VALUES(?,?,?,?,?,0,?,?)").bind(id,run+"-"+name,run+"-"+name,data.hash,staff,now,now)),
      db.prepare("INSERT INTO user_roles VALUES(?,'ADMIN'),(?,'STAFF'),(?,'STAFF')").bind(env.VALIDATION_ADMIN,env.VALIDATION_ADMIN,env.VALIDATION_USER),
      ...await Promise.all([[env.VALIDATION_ADMIN,data.adminToken],[env.VALIDATION_USER,data.userToken]].map(async([id,token])=>db.prepare("INSERT INTO sessions(token_hash,user_id,credential_version,created_at,expires_at) VALUES(?,?,1,?,?)").bind(await digest(token!),id,now,now+86400000))),
    ]);
    return {seeded:true};
  }
  if(operation==="reset-test-limiter"){await clearLimiter(env);return {cleared:true};}
  if(operation==="retention")return (await db.prepare("SELECT state,cleanup_at-created_at duration FROM media_objects WHERE staff_id IN (?,?) AND state='RETIRED'").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE).all()).results;
  if(operation==="cleanup-due")return cleanupMedia(db,env.ASSETS_BUCKET,Date.now());
  if(operation==="inventory")return (await db.prepare("SELECT substr(password_hash,1,instr(password_hash,'$')-1) algorithm,count(*) n FROM users WHERE username_key LIKE ? GROUP BY algorithm").bind(run+"-%").all()).results;
  if(operation==="limiter-proof"){
    const {kind,index,offset=0}=await c.req.json<{kind:"account"|"ip";index:number;offset?:number}>();
    if(!["account","ip"].includes(kind)||!Number.isInteger(index)||index<0||index>31||![0,900001].includes(offset))throw new ApiError("VALIDATION_FAILED");
    const account=await digest(run+"-proof-account-"+(kind==="account"?"one":index));
    const ip=await digest(run+"-proof-ip-"+(kind==="ip"?"one":index));
    const now=Date.now()+offset,attempt=await reserveLogin(db,account,ip,now);
    if(attempt)await finishLogin(db,account,attempt,kind==="account",now);
    return {accepted:!!attempt};
  }
  if(operation==="cleanup"){
    await clearLimiter(env);
    const proofAccounts=await Promise.all(["one",...Array.from({length:32},(_,i)=>String(i))].map(i=>digest(run+"-proof-account-"+i)));
    const proofIps=await Promise.all(["one",...Array.from({length:32},(_,i)=>String(i))].map(i=>digest(run+"-proof-ip-"+i)));
    await db.prepare(`DELETE FROM login_attempts WHERE account_key IN (${proofAccounts.map(()=>"?")})`).bind(...proofAccounts).run();
    await db.prepare(`DELETE FROM login_blocks WHERE (kind='account' AND limiter_key IN (${proofAccounts.map(()=>"?")})) OR (kind='ip' AND limiter_key IN (${proofIps.map(()=>"?")}))`).bind(...proofAccounts,...proofIps).run();
    const {results}=await db.prepare("SELECT object_key FROM media_objects WHERE staff_id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE).all<{object_key:string}>();
    for(const {object_key} of results){
      if(![env.VALIDATION_STAFF,env.VALIDATION_PROFILE].some(id=>object_key.startsWith("staff/"+id+"/")))throw new Error("Unexpected object namespace");
      await env.ASSETS_BUCKET.delete(object_key);
    }
    const users="SELECT id FROM users WHERE username_key LIKE ?";
    const now=Date.now(),pattern=run+"-%";
    await db.batch([
      db.prepare(`UPDATE users SET is_active=0,emergency_disabled_at=?,updated_at=? WHERE username_key LIKE ?`).bind(now,now,pattern),
      db.prepare(`DELETE FROM audit_events WHERE actor_user_id IN (${users}) OR entity_id IN (${users}) OR entity_id IN (SELECT id FROM media_objects WHERE staff_id IN (?,?))`).bind(pattern,pattern,env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
      db.prepare(`DELETE FROM sessions WHERE user_id IN (${users})`).bind(pattern),
      db.prepare(`DELETE FROM user_roles WHERE user_id IN (${users})`).bind(pattern),
      db.prepare("DELETE FROM staff_image_slots WHERE staff_id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
      db.prepare("DELETE FROM media_objects WHERE staff_id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
      db.prepare("DELETE FROM users WHERE username_key LIKE ?").bind(pattern),
      db.prepare("DELETE FROM staff_profiles WHERE id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
    ]);
    return {deletedTestObjects:results.length};
  }
  throw new ApiError("NOT_FOUND");
}
export default {fetch:async(request:Request,env:Env,ctx:ExecutionContext)=>{
  if(new URL(request.url).pathname.startsWith("/__validation/"))return app.fetch(request,env,ctx);
  return server.fetch(request,env,ctx);
}};

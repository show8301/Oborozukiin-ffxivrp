import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { ApiError, type ApiContext, isLocalPhaseTwo } from '../../http/api';
import { digest, newToken } from '../auth/password';
import { redeem } from './admission';
import { active, scene } from './access';

export function randomCode(){
 const value=new Uint32Array(1);
 do { crypto.getRandomValues(value); } while (value[0]!>=4_294_000_000);
 return String(value[0]!%1_000_000).padStart(6,'0');
}

async function fingerprint(c:ApiContext,code:string){
 const key=(c.env as WorkerEnv & {GUEST_CODE_SECRET?:string}).GUEST_CODE_SECRET;
 if(!key||key.length<32)throw new ApiError('SERVICE_UNAVAILABLE');
 const enc=new TextEncoder();
 const mac=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=await crypto.subtle.sign('HMAC',mac,enc.encode('guest-admission:'+code));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}

export async function generate(c:ApiContext){
 const code=randomCode();
 return {code,hash:await fingerprint(c,code)};
}

function cookie(c:ApiContext){
 return isLocalPhaseTwo(c)?'local_guest':'__Host-guest';
}
function attributes(c:ApiContext){
 return {path:'/',secure:!isLocalPhaseTwo(c),httpOnly:true,sameSite:'Strict' as const};
}
export function clearGuest(c:ApiContext){
 deleteCookie(c,cookie(c),attributes(c));
}

// Count attempts before validation, including concurrent requests. Do not store client addresses.
export async function limit(c:ApiContext,kind:'code'|'group',subject:string){
 const now=Date.now(),bucket=await fingerprint(c,kind+':'+subject);
 const [result]=await c.env.DB.batch([
  c.env.DB.prepare(`INSERT INTO guest_attempts VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET
    attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,
    expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
    WHERE expires_at<=? OR attempts<5 RETURNING attempts`).bind(bucket,now+60000,now,now,now),
  c.env.DB.prepare('DELETE FROM guest_attempts WHERE bucket IN (SELECT bucket FROM guest_attempts WHERE expires_at<=? LIMIT 8)').bind(now)
 ]);
 if(!result!.results.length)throw new ApiError('RATE_LIMITED',undefined,60);
}

export async function verify(c:ApiContext,code:string){
 const db=c.env.DB, hash=await fingerprint(c,code);
 const schedule=await db.prepare(`SELECT e.schedule_id FROM ${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
  JOIN orders fee ON fee.id=e.fee_order_id AND fee.status='COMPLETED' WHERE e.code_hash=? AND ${active}`).bind(hash,Date.now()).first<string>('schedule_id');
 if(!schedule)throw new ApiError('INVALID_CREDENTIALS');
 const token=newToken();
 try{await redeem(db,schedule,hash,await digest(token));}
 catch(error){
  if(error instanceof ApiError && error.code==='CONFLICT')throw new ApiError('INVALID_CREDENTIALS');
  throw error;
 }
 setCookie(c,cookie(c),token,{...attributes(c),maxAge:30*86400});
}

export async function current(c:ApiContext){
 const token=getCookie(c,cookie(c));
 if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 const hash=await digest(token);
 const entry=await c.env.DB.prepare(`SELECT e.id,e.schedule_id,e.confirmed,e.group_code,b.business_date
  FROM ${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
  WHERE e.session_hash=? AND ${active}`).bind(hash,Date.now())
  .first<{id:string;schedule_id:string;confirmed:number;group_code:string|null;business_date:string}>();
 if(!entry)return null;
 return {...entry,hash};
}

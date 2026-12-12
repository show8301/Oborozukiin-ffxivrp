// Temporary entrypoint only. The ordinary server entrypoint never imports this module.
import server from "../index";
import { ApiError, isStagingValidation } from "../http/api";
import type { ApiContext } from "../http/api";
import { hashPassword, verifyPassword, digest } from "../modules/auth/password";
import { findActor, reserveLogin, finishLogin } from "../modules/auth/repository";
import { cleanupMedia } from "../modules/media/service";
import { validateUploadedImage } from "../modules/media/image";
import { Hono } from "hono";
import type { AppEnv } from "../http/api";
import { hashWasm, verifyWasm, wasmMemoryBytes } from "./argon2-wasm";

type ValidationEnv = WorkerEnv & {
  STAGING_VALIDATION_TOKEN: string; STAGING_VALIDATION_EXPIRES: string;
  VALIDATION_RUN: string; VALIDATION_ADMIN: string; VALIDATION_STAFF: string;
  VALIDATION_USER: string; VALIDATION_PROFILE: string;
};
const diagnostics = new Hono<AppEnv>();
diagnostics.all("/__validation/:operation", async (c) => {
  if (!isStagingValidation(c)) return c.json({ error: { code: "NOT_FOUND" } }, 404);
  if (c.req.method !== "POST") return c.body(null,405,{Allow:"POST"});
  const env = c.env as ValidationEnv;
  const operation = c.req.param("operation");
  const started = performance.now();
  console.info("staging-validation-start", { run: env.VALIDATION_RUN, operation });
  try {
    const data = await perform(c, env, operation);
    console.info("staging-validation-complete", { run: env.VALIDATION_RUN, operation });
    return c.json({ data, elapsedMs: performance.now()-started });
  } catch (error) {
    const code = error instanceof ApiError ? error.code : error instanceof Error ? error.name : "ERROR";
    console.info("staging-validation-rejected", { run: env.VALIDATION_RUN, operation, code });
    return c.json({ error: { code, message: error instanceof Error ? error.message.slice(0,180) : "failed" } },422);
  }
});
async function perform(c: ApiContext, env: ValidationEnv, operation: string): Promise<unknown> {
  const db = env.DB;
  const run = env.VALIDATION_RUN;
  if (operation === "status") return { run, images: false, now: Date.now(), expires: Number(env.STAGING_VALIDATION_EXPIRES) };
  if (operation.startsWith("wasm-")) {
    const variant = "hash-wasm";
    const { hash } = await c.req.json<{ hash?: string }>();
    if (["wasm-create", "wasm-reset"].includes(operation)) {
      const value = hashWasm(operation === "wasm-create" ? "SyntheticCloud1!" : "SyntheticCloud2!", variant);
      return { created: true, hash: value, memoryBytes: wasmMemoryBytes() };
    }
    if (!["wasm-verify", "wasm-wrong", "wasm-unknown"].includes(operation)) throw new ApiError("NOT_FOUND");
    return { matched: verifyWasm(operation === "wasm-wrong" ? "WrongCloud1!" : "SyntheticCloud1!", operation === "wasm-unknown" ? undefined : hash, variant), memoryBytes: wasmMemoryBytes() };
  }
  if (operation === "kdf-create" || operation === "kdf-reset") {
    const hash = await hashPassword(operation === "kdf-create" ? "SyntheticCloud1!" : "SyntheticCloud2!");
    return { format: hash.split("$").slice(0,3).join("$"), created: true };
  }
  if (operation === "kdf-verify" || operation === "kdf-wrong" || operation === "kdf-unknown") {
    const data = await c.req.json<{hash:string}>();
    return { matched: await verifyPassword(operation === "kdf-wrong" ? "WrongCloud1!" : "SyntheticCloud1!", operation === "kdf-unknown" ? undefined : data.hash) };
  }
  if (operation === "kdf-pbkdf2") {
    const key = await crypto.subtle.importKey("raw",new TextEncoder().encode("SyntheticCloud1!"),"PBKDF2",false,["deriveBits"]);
    const hash = await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",iterations:600_000,salt:new Uint8Array(16)},key,256);
    return { iterations:600_000,bytes:hash.byteLength };
  }
  if (operation === "image") {
    const result = await validateUploadedImage(c.req.raw);
    return {width:result.width,height:result.height,bytes:result.bytes.length,format:"image/webp",sourceHash:result.sourceHash};
  }
  if (operation === "setup") {
    const {hash,adminToken,userToken} = await c.req.json<{hash:string;adminToken:string;userToken:string}>();
    if (!hash.startsWith("argon2id$v=19$m=19456,t=2,p=1$") || !/^[A-Za-z0-9_-]{43}$/.test(adminToken) || !/^[A-Za-z0-9_-]{43}$/.test(userToken)) throw new ApiError("VALIDATION_FAILED");
    const now = Date.now();
    await db.batch([
      ...[[env.VALIDATION_STAFF,"ADMIN"],[env.VALIDATION_PROFILE,"STAFF"]].map(([id,label])=>db.prepare("INSERT INTO staff_profiles (id,character_name,nickname,position,created_at,updated_at) VALUES (?,?,?,'SERVER',?,?)").bind(id,run+label,run+label,now,now)),
      ...[[env.VALIDATION_ADMIN,env.VALIDATION_STAFF],[env.VALIDATION_USER,env.VALIDATION_PROFILE]].map(([id,staffId])=>db.prepare("INSERT INTO users (id,username,username_key,password_hash,staff_id,must_change_password,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?)").bind(id,run+id,run+id,hash,staffId,now,now)),
      db.prepare("INSERT INTO user_roles VALUES (?, 'ADMIN'), (?, 'STAFF'), (?, 'STAFF')").bind(env.VALIDATION_ADMIN,env.VALIDATION_ADMIN,env.VALIDATION_USER),
      ...await Promise.all([[env.VALIDATION_ADMIN,adminToken],[env.VALIDATION_USER,userToken]].map(async ([id,token])=>db.prepare("INSERT INTO sessions(token_hash,user_id,credential_version,created_at,expires_at) VALUES (?,?,1,?,?)").bind(await digest(token!),id,now,now+86_400_000))),
    ]);
    return {adminId:env.VALIDATION_ADMIN,staffId:env.VALIDATION_STAFF,userId:env.VALIDATION_USER,profileId:env.VALIDATION_PROFILE};
  }
  if (operation === "session-expiry") {
    const {token} = await c.req.json<{token:string}>(); const tokenHash=await digest(token);
    const actor=await findActor(db,tokenHash,Date.now());
    if (!actor) throw new ApiError("UNAUTHENTICATED");
    return {before:!!await findActor(db,tokenHash,actor.expiresAt-1),at:!!await findActor(db,tokenHash,actor.expiresAt),duration:86_400_000};
  }
  if (operation === "limiter") {
    const {key,index,failed,offset=0} = await c.req.json<{key:"account"|"ip";index:number;failed:boolean;offset?:number}>();
    if (!Number.isInteger(index)||index<0||index>31||![0,900_001].includes(offset)) throw new ApiError("VALIDATION_FAILED");
    const accountKey=await digest(run+"limiter"+(key==="ip"?index:"account"));
    const ipKey=await digest(run+"source"+(key==="ip"?"ip":index));
    const now=Date.now()+offset;const attempt=await reserveLogin(db,accountKey,ipKey,now);
    if (attempt) await finishLogin(db,accountKey,attempt,failed,now);
    return {accepted:!!attempt};
  }
  if (operation === "media-retention") {
    const rows = await db.prepare(`SELECT state,cleanup_at-created_at AS retention FROM media_objects WHERE staff_id IN (?,?) AND state='RETIRED'`).bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE).all();
    return rows.results;
  }
  if (operation === "cleanup-due-test-object") {
    // Only accelerate an unpublished synthetic failed intent; never shorten published media retention.
    const {id}=await c.req.json<{id:string}>();
    await db.prepare(`UPDATE media_objects SET cleanup_at=? WHERE id=? AND staff_id IN (?,?) AND state='RETIRED' AND NOT EXISTS(SELECT 1 FROM staff_image_slots WHERE media_id=?)`).bind(Date.now(),id,env.VALIDATION_STAFF,env.VALIDATION_PROFILE,id).run();
    return cleanupMedia(db,env.ASSETS_BUCKET);
  }
  if (operation === "cleanup") {
    const {results}=await db.prepare("SELECT object_key FROM media_objects WHERE staff_id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE).all<{object_key:string}>();
    for(const {object_key} of results){
      if(![env.VALIDATION_STAFF,env.VALIDATION_PROFILE].some(id=>object_key.startsWith('staff/'+id+'/')))throw new Error('Unexpected R2 key');
      await env.ASSETS_BUCKET.delete(object_key);
    }
    const now=Date.now();
    await db.batch([
      db.prepare("UPDATE users SET is_active=0,emergency_disabled_at=?,updated_at=? WHERE id IN (?,?)").bind(now,now,env.VALIDATION_ADMIN,env.VALIDATION_USER),
      db.prepare("DELETE FROM audit_events WHERE actor_user_id IN (?,?) OR entity_id IN (SELECT id FROM media_objects WHERE staff_id IN (?,?)) OR entity_id IN (?,?,?,?)").bind(env.VALIDATION_ADMIN,env.VALIDATION_USER,env.VALIDATION_STAFF,env.VALIDATION_PROFILE,env.VALIDATION_ADMIN,env.VALIDATION_USER,env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
      db.prepare("DELETE FROM sessions WHERE user_id IN (?,?)").bind(env.VALIDATION_ADMIN,env.VALIDATION_USER),
      db.prepare("DELETE FROM user_roles WHERE user_id IN (?,?)").bind(env.VALIDATION_ADMIN,env.VALIDATION_USER),
      db.prepare("DELETE FROM staff_image_slots WHERE staff_id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
      db.prepare("DELETE FROM media_objects WHERE staff_id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
      db.prepare("DELETE FROM users WHERE id IN (?,?)").bind(env.VALIDATION_ADMIN,env.VALIDATION_USER),
      db.prepare("DELETE FROM staff_profiles WHERE id IN (?,?)").bind(env.VALIDATION_STAFF,env.VALIDATION_PROFILE),
    ]);
    return {deletedTestObjects:results.length};
  }
  throw new ApiError("NOT_FOUND");
}
export default {
  async fetch(request: Request,env: ValidationEnv,ctx: ExecutionContext) {
    if (new URL(request.url).pathname.startsWith('/__validation/')) return diagnostics.fetch(request,env,ctx);
    return server.fetch(request,env,ctx);
  },
};

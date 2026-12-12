import { tinyWebp, structuralWebp } from "../fixtures/media";
import { env, exports } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { digest } from "../../src/server/modules/auth/password";
import { findActor } from "../../src/server/modules/auth/repository";
import { cleanupMedia, putStaffImage } from "../../src/server/modules/media/service";
import { RETENTION_MS } from "../../src/server/modules/media/repository";
import { assertCode, LOCAL_ORIGIN, migrate, request, seedUser, signin } from "./phase-two-fixture";

const webp = tinyWebp();

beforeAll(migrate);

function imageRequest(path: string, method: string, cookie: string, bytes = webp, type = "image/webp", uploadKey?: string) {
  return exports.default.fetch(LOCAL_ORIGIN + path, {
    method, headers: { Origin: LOCAL_ORIGIN, Cookie: cookie, "Content-Type": type,
      ...(uploadKey ? { "Idempotency-Key": uploadKey } : {}),
    },
    body: new Uint8Array(bytes),
  });
}

it("validates, converts and manages private R2 assets with a seven-day retirement period", async () => {
  const staffId = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO staff_profiles
    (id, character_name, nickname, position, created_at, updated_at) VALUES (?, '店員測試', '月', 'SERVER', ?, ?)`)
    .bind(staffId, Date.now(), Date.now()).run();
  await seedUser("media-owner", ["STAFF"], staffId);
  await seedUser("media-admin", ["ADMIN"]);
  const owner = await signin("media-owner");
  const admin = await signin("media-admin");

  await assertCode(await imageRequest("/api/staff-portal/avatar", "PUT", owner, webp, "image/jpeg"),
    415, "UNSUPPORTED_MEDIA_TYPE");
  const tooWide = structuralWebp(4097, 1);
  await assertCode(await imageRequest("/api/staff-portal/avatar", "PUT", owner, tooWide, "image/webp"), 413, "PAYLOAD_TOO_LARGE");
  await assertCode(await imageRequest("/api/staff-portal/avatar", "PUT", admin, webp), 403, "FORBIDDEN");

  const uploadKey = crypto.randomUUID();
  const first = await imageRequest("/api/staff-portal/avatar", "PUT", owner, webp, "image/webp", uploadKey);
  expect(first.status).toBe(201);
  const { data: { id: oldAvatar } } = await first.json<{ data: { id: string } }>();
  const replay = await imageRequest("/api/staff-portal/avatar", "PUT", owner, webp, "image/webp", uploadKey);
  expect(await replay.json()).toEqual({ data: { id: oldAvatar } });
  const asset = await request("/api/media/" + oldAvatar, "GET", undefined, owner);
  expect(asset.headers.get("content-type")).toBe("image/webp");
  expect(asset.headers.get("cache-control")).toBe("no-store");
  expect(new TextDecoder().decode((await asset.arrayBuffer()).slice(8, 12))).toBe("WEBP");
  await assertCode(await request("/api/media/" + oldAvatar), 404, "NOT_FOUND");

  expect((await request("/api/admin/staff/" + staffId, "PATCH", { isPublic: true }, admin)).status).toBe(200);
  expect((await request("/api/media/" + oldAvatar)).status).toBe(200);
  const replaced = await imageRequest("/api/staff-portal/avatar", "PUT", owner);
  expect(replaced.status).toBe(201);
  await assertCode(await request("/api/media/" + oldAvatar), 404, "NOT_FOUND");
  const retired = await env.DB.prepare("SELECT object_key, cleanup_at FROM media_objects WHERE id = ?")
    .bind(oldAvatar).first<{ object_key: string; cleanup_at: number }>();
  if (!retired) throw new Error("Retired media is missing");
  expect(retired.cleanup_at - Date.now()).toBeGreaterThan(RETENTION_MS - 5000);
  expect(await cleanupMedia(env.DB, env.ASSETS_BUCKET, retired.cleanup_at - 1)).toEqual({ deleted: 0, failed: 0 });
  expect(await env.ASSETS_BUCKET.head(retired.object_key)).not.toBeNull();
  expect(await cleanupMedia(env.DB, env.ASSETS_BUCKET, retired.cleanup_at)).toEqual({ deleted: 1, failed: 0 });
  expect(await env.ASSETS_BUCKET.head(retired.object_key)).toBeNull();

  const photos = await Promise.all(
    Array.from({ length: 6 }, () => imageRequest("/api/staff-portal/photos", "POST", owner)),
  );
  expect(photos.map((response) => response.status).sort()).toEqual([201, 201, 201, 201, 201, 409]);
  const overflow = photos.find((item) => item.status === 409);
  if (!overflow) throw new Error("Gallery limit response missing");
  await assertCode(overflow, 409, "PHOTO_LIMIT_REACHED");
  expect(await env.DB.prepare("SELECT count(*) AS n FROM staff_image_slots WHERE staff_id = ? AND slot > 0")
    .bind(staffId).first("n")).toBe(5);

  // The losing gallery upload must leave no published slot and remain cleanable.
  expect(await cleanupMedia(env.DB, env.ASSETS_BUCKET)).toEqual({ deleted: 1, failed: 0 });
  const actor = await findActor(env.DB, await digest(owner.split("=")[1]!), Date.now());
  if (!actor) throw new Error("Expected media actor");
  const before = await env.DB.prepare("SELECT media_id FROM staff_image_slots WHERE staff_id = ? AND slot = 0").bind(staffId).first("media_id");
  await expect(putStaffImage(env.DB, { put: async () => { throw new Error("synthetic R2 failure"); } }, actor,
    "STAFF", staffId, true, { bytes: webp, width: 2, height: 2, sourceHash: "synthetic-failed-source" }, crypto.randomUUID(), null)).rejects.toThrow("synthetic R2 failure");
  expect(await env.DB.prepare("SELECT media_id FROM staff_image_slots WHERE staff_id = ? AND slot = 0").bind(staffId).first("media_id")).toBe(before);
  const time = Date.now();
  expect(await cleanupMedia(env.DB, { delete: async () => { throw new Error("synthetic cleanup failure"); } }, time)).toEqual({ deleted: 0, failed: 1 });
  expect(await cleanupMedia(env.DB, env.ASSETS_BUCKET, time + 300_001)).toEqual({ deleted: 1, failed: 0 });
}, 20_000);

it("retries never-published failures with the same key and cannot republish a retired success", async()=>{
  const staffId=crypto.randomUUID(),now=Date.now();
  await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?, '重試','重試','SERVER',?,?)").bind(staffId,now,now).run();
  await seedUser("retry-owner",["STAFF"],staffId);
  const cookie=await signin("retry-owner");
  const actor=await findActor(env.DB,await digest(cookie.split("=")[1]!),Date.now());
  if(!actor) throw new Error("Actor missing");
  const key=crypto.randomUUID();
  const image={bytes:webp,width:2,height:2,sourceHash:"synthetic-retry-source"};
  await expect(putStaffImage(env.DB,{put:async()=>{throw new Error("synthetic failure");}},actor,"STAFF",staffId,true,image,crypto.randomUUID(),key)).rejects.toThrow("synthetic failure");
  const id=await putStaffImage(env.DB,env.ASSETS_BUCKET,actor,"STAFF",staffId,true,image,crypto.randomUUID(),key);
  expect(await putStaffImage(env.DB,env.ASSETS_BUCKET,actor,"STAFF",staffId,true,image,crypto.randomUUID(),key)).toBe(id);
  expect(await env.DB.prepare("SELECT count(*) n FROM staff_image_slots WHERE staff_id=?").bind(staffId).first("n")).toBe(1);
  expect(await env.DB.prepare("SELECT count(*) n FROM audit_events WHERE entity_id=? AND action='STAFF_MEDIA_UPLOADED'").bind(id).first("n")).toBe(1);
  await imageRequest("/api/staff-portal/avatar","DELETE",cookie);
  await expect(putStaffImage(env.DB,env.ASSETS_BUCKET,actor,"STAFF",staffId,true,image,crypto.randomUUID(),key)).rejects.toThrow();
});

it.each(["role","disable","departure"])("blocks media publication when %s changes during R2 put",async(change)=>{
  const staffId=crypto.randomUUID(),now=Date.now();
  await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?, '撤銷','撤銷','SERVER',?,?)").bind(staffId,now,now).run();
  const userId=await seedUser("media-race-"+change,["STAFF"],staffId);
  const cookie=await signin("media-race-"+change);
  const actor=await findActor(env.DB,await digest(cookie.split("=")[1]!),Date.now());
  if(!actor)throw new Error("Actor missing");
  const image={bytes:webp,width:2,height:2,sourceHash:"race-before"};
  const original=await putStaffImage(env.DB,env.ASSETS_BUCKET,actor,"STAFF",staffId,true,image,crypto.randomUUID(),null);
  const bucket={put:async(...args:Parameters<R2Bucket["put"]>)=>{
    const result=await env.ASSETS_BUCKET.put(...args);
    if(change==="role")await env.DB.prepare("DELETE FROM user_roles WHERE user_id=? AND role_code='STAFF'").bind(userId).run();
    if(change==="disable")await env.DB.prepare("UPDATE users SET is_active=0,updated_at=? WHERE id=?").bind(Date.now(),userId).run();
    if(change==="departure")await env.DB.prepare("UPDATE staff_profiles SET employment_status='DEPARTED',updated_at=? WHERE id=?").bind(Date.now(),staffId).run();
    return result;
  }};
  await expect(putStaffImage(env.DB,bucket,actor,"STAFF",staffId,true,{...image,sourceHash:"race-after"},crypto.randomUUID(),crypto.randomUUID())).rejects.toMatchObject({code:"FORBIDDEN"});
  expect(await env.DB.prepare("SELECT media_id FROM staff_image_slots WHERE staff_id=? AND slot=0").bind(staffId).first("media_id")).toBe(original);
  expect(await env.DB.prepare("SELECT state FROM media_objects WHERE staff_id=? AND source_hash='race-after'").bind(staffId).first("state")).toBe("RETIRED");
});

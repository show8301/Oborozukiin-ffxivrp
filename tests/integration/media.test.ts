import { env, exports } from "cloudflare:workers";
import { beforeAll, expect, it } from "vitest";
import { digest } from "../../src/server/modules/auth/password";
import { findActor } from "../../src/server/modules/auth/repository";
import { cleanupMedia, putStaffImage } from "../../src/server/modules/media/service";
import { RETENTION_MS } from "../../src/server/modules/media/repository";
import { assertCode, LOCAL_ORIGIN, migrate, request, seedUser, signin } from "./phase-two-fixture";

const sample = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=";
const png = Uint8Array.from(atob(sample), (character) => character.charCodeAt(0));

beforeAll(migrate);

function imageRequest(path: string, method: string, cookie: string, bytes = png, type = "image/png", uploadKey?: string) {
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

  await assertCode(await imageRequest("/api/staff-portal/avatar", "PUT", owner, png, "image/jpeg"),
    415, "UNSUPPORTED_MEDIA_TYPE");
  const tooWide = png.slice();
  new DataView(tooWide.buffer).setUint32(16, 8193);
  await assertCode(await imageRequest("/api/staff-portal/avatar", "PUT", owner, tooWide), 413, "PAYLOAD_TOO_LARGE");
  await assertCode(await imageRequest("/api/staff-portal/avatar", "PUT", admin, png), 403, "FORBIDDEN");

  const uploadKey = crypto.randomUUID();
  const first = await imageRequest("/api/staff-portal/avatar", "PUT", owner, png, "image/png", uploadKey);
  expect(first.status).toBe(201);
  const { data: { id: oldAvatar } } = await first.json<{ data: { id: string } }>();
  const replay = await imageRequest("/api/staff-portal/avatar", "PUT", owner, png, "image/png", uploadKey);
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
    "STAFF", staffId, true, { bytes: png, width: 2, height: 2, sourceHash: "synthetic-failed-source" }, crypto.randomUUID(), null)).rejects.toThrow("synthetic R2 failure");
  expect(await env.DB.prepare("SELECT media_id FROM staff_image_slots WHERE staff_id = ? AND slot = 0").bind(staffId).first("media_id")).toBe(before);
  const time = Date.now();
  expect(await cleanupMedia(env.DB, { delete: async () => { throw new Error("synthetic cleanup failure"); } }, time)).toEqual({ deleted: 0, failed: 1 });
  expect(await cleanupMedia(env.DB, env.ASSETS_BUCKET, time + 300_001)).toEqual({ deleted: 1, failed: 0 });
}, 20_000);

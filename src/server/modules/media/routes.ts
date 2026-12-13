import { Hono } from "hono";
import { ApiError, isPhaseTwoAllowed, requireMediaTrial, sameOrigin } from "../../http/api";
import type { ApiContext, AppEnv } from "../../http/api";
import { putMenuImage, removeMenuImage } from "./menu";
import { integer, jsonObject } from "../../http/validation";
import { idField } from "../../http/validation";
import { readActor, requireSession } from "../auth/session";
import { validateUploadedImage } from "./image";
import { getStaffImage, putStaffImage, removeStaffImage } from "./service";

const staff = requireSession({ role: "STAFF" });
const admin = requireSession({ role: "ADMIN" });
type Role = "STAFF" | "ADMIN";

function ownStaffId(context: ApiContext) {
  const id = context.get("actor").staffId;
  if (!id) throw new ApiError("FORBIDDEN");
  return id;
}

async function upload(context: ApiContext, role: Role, staffId: string, avatar: boolean) {
  const { DB, ASSETS_BUCKET } = context.env;
  const image = await validateUploadedImage(context.req.raw);
  const uploadKey = context.req.header("Idempotency-Key");
  const id = await putStaffImage(DB, ASSETS_BUCKET, context.get("actor"), role, staffId, avatar, image,
    context.get("requestId"), uploadKey === undefined ? null : idField(uploadKey, "Idempotency-Key"));
  context.header("Location", "/api/media/" + id);
  return context.json({ data: { id } }, 201);
}

async function remove(context: ApiContext, role: Role, staffId: string, id: string | null) {
  await removeStaffImage(context.env.DB, context.get("actor"), role, staffId,
    id ? "photo" : "avatar", id, context.get("requestId"));
  return context.body(null, 204);
}

export const mediaRoutes = new Hono<AppEnv>().get("/:id", async (context) => {
  const actor = isPhaseTwoAllowed(context) ? await readActor(context) : null;
  return getStaffImage(context.env.DB, context.env.ASSETS_BUCKET, idField(context.req.param("id")), actor);
});

export const ownMediaRoutes = new Hono<AppEnv>()
  .put("/avatar", requireMediaTrial, sameOrigin, staff, (context) => upload(context, "STAFF", ownStaffId(context), true))
  .delete("/avatar", requireMediaTrial, sameOrigin, staff, (context) => remove(context, "STAFF", ownStaffId(context), null))
  .post("/photos", requireMediaTrial, sameOrigin, staff, (context) => upload(context, "STAFF", ownStaffId(context), false))
  .delete("/photos/:photoId", requireMediaTrial, sameOrigin, staff, (context) =>
    remove(context, "STAFF", ownStaffId(context), idField(context.req.param("photoId"), "photoId")),
  );

export const adminMediaRoutes = new Hono<AppEnv>()
  .put("/:id/avatar", requireMediaTrial, sameOrigin, admin, (context) =>
    upload(context, "ADMIN", idField(context.req.param("id")), true),
  )
  .delete("/:id/avatar", requireMediaTrial, sameOrigin, admin, (context) =>
    remove(context, "ADMIN", idField(context.req.param("id")), null),
  )
  .post("/:id/photos", requireMediaTrial, sameOrigin, admin, (context) =>
    upload(context, "ADMIN", idField(context.req.param("id")), false),
  )
  .delete("/:id/photos/:photoId", requireMediaTrial, sameOrigin, admin, (context) =>
    remove(context, "ADMIN", idField(context.req.param("id")), idField(context.req.param("photoId"), "photoId")),
  );

export const menuMediaRoutes = new Hono<AppEnv>()
  .put("/:id/image", requireMediaTrial, sameOrigin, admin, async c => {
    const header = c.req.header("If-Match");
    const version = integer(header && /^\d+$/.test(header) ? Number(header) : null,"If-Match",1);
    const image = await validateUploadedImage(c.req.raw);
    const id = await putMenuImage(c.env.DB,c.env.ASSETS_BUCKET,c.get("actor"),idField(c.req.param("id")),version,
      image,c.get("requestId"),idField(c.req.header("Idempotency-Key"),"Idempotency-Key"));
    c.header("Location","/api/media/" + id);
    return c.json({ data: { id } },201);
  })
  .delete("/:id/image", requireMediaTrial, sameOrigin, admin, async c => {
    const body = await jsonObject(c.req.raw,["version"]);
    await removeMenuImage(c.env.DB,c.get("actor"),idField(c.req.param("id")),integer(body.version,"version",1),c.get("requestId"));
    return c.body(null,204);
  });

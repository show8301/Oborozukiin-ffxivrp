import { AVATAR_EDGE, GALLERY_EDGE } from "../../../shared/image-policy";
import { Hono } from "hono";
import { ApiError, isLocalPhaseTwo, requireLocalPhaseTwo, sameOrigin } from "../../http/api";
import type { ApiContext, AppEnv } from "../../http/api";
import { idField } from "../../http/validation";
import { readActor, requireSession } from "../auth/session";
import { normalizeImage } from "./image";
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
  const { DB, ASSETS_BUCKET, LOCAL_IMAGES } = context.env;
  if (!LOCAL_IMAGES) throw new ApiError("SERVICE_UNAVAILABLE");
  const image = await normalizeImage(context.req.raw, LOCAL_IMAGES, avatar ? AVATAR_EDGE : GALLERY_EDGE);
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
  const actor = isLocalPhaseTwo(context) ? await readActor(context) : null;
  return getStaffImage(context.env.DB, context.env.ASSETS_BUCKET, idField(context.req.param("id")), actor);
});

export const ownMediaRoutes = new Hono<AppEnv>()
  .put("/avatar", requireLocalPhaseTwo, sameOrigin, staff, (context) => upload(context, "STAFF", ownStaffId(context), true))
  .delete("/avatar", requireLocalPhaseTwo, sameOrigin, staff, (context) => remove(context, "STAFF", ownStaffId(context), null))
  .post("/photos", requireLocalPhaseTwo, sameOrigin, staff, (context) => upload(context, "STAFF", ownStaffId(context), false))
  .delete("/photos/:photoId", requireLocalPhaseTwo, sameOrigin, staff, (context) =>
    remove(context, "STAFF", ownStaffId(context), idField(context.req.param("photoId"), "photoId")),
  );

export const adminMediaRoutes = new Hono<AppEnv>()
  .put("/:id/avatar", requireLocalPhaseTwo, sameOrigin, admin, (context) =>
    upload(context, "ADMIN", idField(context.req.param("id")), true),
  )
  .delete("/:id/avatar", requireLocalPhaseTwo, sameOrigin, admin, (context) =>
    remove(context, "ADMIN", idField(context.req.param("id")), null),
  )
  .post("/:id/photos", requireLocalPhaseTwo, sameOrigin, admin, (context) =>
    upload(context, "ADMIN", idField(context.req.param("id")), false),
  )
  .delete("/:id/photos/:photoId", requireLocalPhaseTwo, sameOrigin, admin, (context) =>
    remove(context, "ADMIN", idField(context.req.param("id")), idField(context.req.param("photoId"), "photoId")),
  );

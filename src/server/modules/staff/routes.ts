import { EXTRA_SERVICES } from '../../../shared/services';
import { Hono } from "hono";
import { ApiError, requireLocalPhaseTwo, sameOrigin } from "../../http/api";
import type { AppEnv } from "../../http/api";
import { integer, booleanField, choice, idField, jsonObject, textField } from "../../http/validation";
import { requireSession } from "../auth/session";
import { listStaff, POSITIONS, RP_LEVELS } from "./repository";
import type { OwnProfile, StaffChanges } from "./repository";
import { reorderStaff, createStaff, editStaff, getStaff, managedProfile, publicProfile, publicStaffByPosition } from "./service";

const selfFields = ["version","offerings","personalServices","introduction", "keywords", "services", "rpLevels"] as const;
const managementFields = ["characterName", "nickname", "position", "sortOrder", "isPublic", "employmentStatus"] as const;

function tags(value: unknown, field: string) {
  if (!Array.isArray(value) || value.length > 20) throw new ApiError("VALIDATION_FAILED", field);
  return [...new Set(value.map((tag: unknown) => textField(tag, field, 1, 64).trim()).filter(Boolean))];
}

function ownFields(input: Record<string, unknown>): OwnProfile {
  const result: OwnProfile = {};
  if ('version' in input) result.version=integer(input.version,'version',1);
  if ('offerings' in input) {
    if (!Array.isArray(input.offerings)||input.offerings.length>3) throw new ApiError('VALIDATION_FAILED','offerings');
    result.offerings=[...new Set(input.offerings.map(v=>choice(v,'offerings',EXTRA_SERVICES)))];
  }
  if ('personalServices' in input) {
    if (!Array.isArray(input.personalServices)||input.personalServices.length>20) throw new ApiError('VALIDATION_FAILED','personalServices');
    result.personalServices=input.personalServices.map((v:unknown)=>{
      if(!v||typeof v!=='object'||Array.isArray(v))throw new ApiError('VALIDATION_FAILED','personalServices');
      const r=v as Record<string,unknown>;
      if(Object.keys(r).some(k=>!['id','name','price','unitLabel'].includes(k)))throw new ApiError('VALIDATION_FAILED','personalServices');
      const name=textField(r.name,'name',1,100).trim(),unitLabel=textField(r.unitLabel,'unitLabel',1,40).trim();
      if(!name||!unitLabel)throw new ApiError('VALIDATION_FAILED');
      return {id:idField(r.id),name,unitLabel,price:integer(r.price,'price')};
    });
    if(new Set(result.personalServices.map(s=>s.id)).size!==result.personalServices.length)throw new ApiError('VALIDATION_FAILED','personalServices');
  }
  if (('personalServices' in input || 'offerings' in input) && result.version===undefined)throw new ApiError('VALIDATION_FAILED','version');
  if ("introduction" in input) result.introduction = textField(input.introduction, "introduction", 0, 4000);
  if ("keywords" in input) result.keywords = tags(input.keywords, "keywords");
  if ("services" in input) result.services = tags(input.services, "services");
  if ("rpLevels" in input) {
    if (!Array.isArray(input.rpLevels) || input.rpLevels.length > 3) throw new ApiError("VALIDATION_FAILED", "rpLevels");
    result.rpLevels = [...new Set(input.rpLevels.map((level: unknown) => choice(level, "rpLevels", RP_LEVELS)))];
  }
  return result;
}

function managementIdentity(input: Record<string, unknown>) {
  return {
    characterName: textField(input.characterName, "characterName", 1, 100),
    nickname: textField(input.nickname, "nickname", 1, 100),
    position: choice(input.position, "position", POSITIONS),
  };
}

function changes(input: Record<string, unknown>): StaffChanges {
  if (!Object.keys(input).length) throw new ApiError("VALIDATION_FAILED");
  const update: StaffChanges = ownFields(input);
  if ("characterName" in input) update.characterName = textField(input.characterName, "characterName", 1, 100);
  if ("nickname" in input) update.nickname = textField(input.nickname, "nickname", 1, 100);
  if ("position" in input) update.position = choice(input.position, "position", POSITIONS);
  if ("sortOrder" in input) {
    if (typeof input.sortOrder !== "number" || !Number.isSafeInteger(input.sortOrder) || input.sortOrder < 0) {
      throw new ApiError("VALIDATION_FAILED", "sortOrder");
    }
    update.sortOrder = input.sortOrder;
  }
  if ("isPublic" in input) update.isPublic = booleanField(input.isPublic, "isPublic");
  if ("employmentStatus" in input) update.employmentStatus = choice(input.employmentStatus, "employmentStatus", ["ACTIVE", "DEPARTED"] as const);
  return update;
}

export const publicStaffRoutes = new Hono<AppEnv>()
  .get("/", async (context) => context.json({ data: await publicStaffByPosition(context.env.DB) }))
  .get("/:id", async (context) => {
    const row = await getStaff(context.env.DB, idField(context.req.param("id")), true);
    return context.json({ data: publicProfile(row) });
  });

const staff = requireSession({ role: "STAFF" });
const admin = requireSession({ role: "ADMIN" });

export const ownStaffRoutes = new Hono<AppEnv>()
  .get("/profile", requireLocalPhaseTwo, staff, async (context) => {
    const id = context.get("actor").staffId;
    if (!id) throw new ApiError("FORBIDDEN");
    return context.json({ data: managedProfile(await getStaff(context.env.DB, id)) });
  })
  .patch("/profile", requireLocalPhaseTwo, sameOrigin, staff, async (context) => {
    const actor = context.get("actor");
    if (!actor.staffId) throw new ApiError("FORBIDDEN");
    const input = await jsonObject(context.req.raw, selfFields);
    if (!Object.keys(input).length) throw new ApiError("VALIDATION_FAILED");
    await editStaff(context.env.DB, actor, "STAFF", actor.staffId, ownFields(input), context.get("requestId"));
    return context.json({ data: managedProfile(await getStaff(context.env.DB, actor.staffId)) });
  });

export const adminStaffRoutes = new Hono<AppEnv>()
  .get("/", requireLocalPhaseTwo, admin, async (context) =>
    context.json({ data: (await listStaff(context.env.DB, false)).map(managedProfile) }),
  )
  .post("/", requireLocalPhaseTwo, sameOrigin, admin, async (context) => {
    const input = await jsonObject(context.req.raw, ["characterName", "nickname", "position"]);
    const id = await createStaff(context.env.DB, context.get("actor"), managementIdentity(input), context.get("requestId"));
    context.header("Location", "/api/admin/staff/" + id);
    return context.json({ data: managedProfile(await getStaff(context.env.DB, id)) }, 201);
  })
  .patch('/order',requireLocalPhaseTwo,sameOrigin,admin,async c=>{
    const b=await jsonObject(c.req.raw,['entries']);
    if(!Array.isArray(b.entries)||b.entries.length<1||b.entries.length>200)throw new ApiError('VALIDATION_FAILED','entries');
    const entries=b.entries.map((v:unknown)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new ApiError('VALIDATION_FAILED');const r=v as Record<string,unknown>;if(Object.keys(r).some(k=>!['id','version'].includes(k)))throw new ApiError('VALIDATION_FAILED');return {id:idField(r.id),version:integer(r.version,'version',1)};});
    if(new Set(entries.map(e=>e.id)).size!==entries.length)throw new ApiError('VALIDATION_FAILED');
    await reorderStaff(c.env.DB,c.get('actor'),entries,c.get('requestId'));return c.body(null,204);
  })
  .get("/:id", requireLocalPhaseTwo, admin, async (context) =>
    context.json({ data: managedProfile(await getStaff(context.env.DB, idField(context.req.param("id")))) }),
  )
  .patch("/:id", requireLocalPhaseTwo, sameOrigin, admin, async (context) => {
    const id = idField(context.req.param("id"));
    const input = await jsonObject(context.req.raw, [...selfFields, ...managementFields]);
    await editStaff(context.env.DB, context.get("actor"), "ADMIN", id, changes(input), context.get("requestId"));
    return context.json({ data: managedProfile(await getStaff(context.env.DB, id)) });
  });

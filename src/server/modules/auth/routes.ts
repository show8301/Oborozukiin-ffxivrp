import {orderMode} from '../guest/cutover';
import { validNewPassword } from "../../../shared/password-policy";
import { Hono } from "hono";
import { ApiError, isLocalPhaseTwo, orderPreview, isPhaseTwoAllowed, isStagingTrial, requireLocalPhaseTwo, sameOrigin } from "../../http/api";
import type { ApiContext, AppEnv, Role } from "../../http/api";
import { idField, jsonObject, textField } from "../../http/validation";
import { passwordTestIterations } from "./password";
import { ROLES } from "./repository";
import { changePassword, createAccount, listAccounts, login, logout, resetPassword, updateAccount } from "./service";
import { clearSession, publicActor, requireSession, setSession } from "./session";
import { isProductionRequest } from '../../http/production';
import type { ProductionSettings } from '../../http/production';

function candidate(context: ApiContext) {
  if (isStagingTrial(context) || isProductionRequest(context.req.url, context.env as ProductionSettings)) return 5000;
  const value = (context.env as WorkerEnv & { KDF_TEST_ITERATIONS?: string }).KDF_TEST_ITERATIONS;
  if (!isPhaseTwoAllowed(context)) throw new ApiError("SERVICE_UNAVAILABLE");
  try { return passwordTestIterations(value); }
  catch { throw new ApiError("SERVICE_UNAVAILABLE"); }
}

function passwordField(value: unknown, field = "password") {
  if (!validNewPassword(value)) throw new ApiError("VALIDATION_FAILED", field);
  return value;
}

function usernameField(value: unknown) {
  const name = textField(value, "username", 3, 64);
  if (!/^[A-Za-z0-9_.-]+$/.test(name)) throw new ApiError("VALIDATION_FAILED", "username");
  return name;
}

function roleFields(value: unknown): Role[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > ROLES.length) {
    throw new ApiError("VALIDATION_FAILED", "roles");
  }
  const selected = ROLES.filter((role) => value.includes(role));
  if (selected.length !== value.length) throw new ApiError("VALIDATION_FAILED", "roles");
  return selected;
}

export const authRoutes = new Hono<AppEnv>();
const limited = requireSession({ allowPasswordChange: true });
const admin = requireSession({ role: "ADMIN" });

authRoutes.post("/login", requireLocalPhaseTwo, sameOrigin, async (context) => {
  const input = await jsonObject(context.req.raw, ["username", "password"]);
  const username = usernameField(input.username);
  const password = textField(input.password, "password", 1, 256);
  // CF-Connecting-IP is populated by the Cloudflare edge for the bounded hosted validation.
  // Never use X-Forwarded-For or a client body value as the source IP.
  const ip = isLocalPhaseTwo(context) ? "loopback" : context.req.header("CF-Connecting-IP");
  if (!ip) throw new ApiError("SERVICE_UNAVAILABLE");
  const result = await login(context.env.DB, username, password, ip, candidate(context));
  setSession(context, result.token);
  return context.json({ data: { mustChangePassword: result.mustChangePassword } });
});

authRoutes.get("/me", requireLocalPhaseTwo, limited, async (context) =>
  context.json({ data: { ...publicActor(context.get("actor")), ...(orderPreview(context)?{orderMode:await orderMode(context.env.DB)}:{}), ...(orderPreview(context) && context.get("actor").guestDesk ? {guestDesk:true} : {}) } }),
);

authRoutes.post("/logout", requireLocalPhaseTwo, sameOrigin, limited, async (context) => {
  await logout(context.env.DB, context.get("actor"));
  clearSession(context);
  return context.body(null, 204);
});

authRoutes.post("/change-password", requireLocalPhaseTwo, sameOrigin, requireSession({ allowPasswordChange: true, includePassword: true }), async (context) => {
  const input = await jsonObject(context.req.raw, ["currentPassword", "newPassword"]);
  await changePassword(context.env.DB, context.get("actor"), textField(input.currentPassword, "currentPassword", 1, 256),
    passwordField(input.newPassword, "newPassword"), context.get("requestId"), candidate(context), context.get("passwordHash"));
  clearSession(context);
  return context.body(null, 204);
});

export const accountRoutes = new Hono<AppEnv>();

accountRoutes.get("/", requireLocalPhaseTwo, admin, async (context) =>
  context.json({ data: await listAccounts(context.env.DB) }),
);

accountRoutes.post("/", requireLocalPhaseTwo, sameOrigin, admin, async (context) => {
  const input = await jsonObject(context.req.raw, ["username", "password", "roles", "staffId"]);
  const id = await createAccount(context.env.DB, context.get("actor"), {
    username: usernameField(input.username),
    password: passwordField(input.password),
    roles: roleFields(input.roles),
    staffId: input.staffId == null ? null : idField(input.staffId, "staffId"),
  }, context.get("requestId"), candidate(context));
  return context.json({ data: { id } }, 201);
});

accountRoutes.patch("/:id", requireLocalPhaseTwo, sameOrigin, admin, async (context) => {
  const input = await jsonObject(context.req.raw, ["roles", "staffId", "active", "password"]);
  if (Object.keys(input).length === 0) throw new ApiError("VALIDATION_FAILED");
  if (input.active !== undefined && typeof input.active !== "boolean") throw new ApiError("VALIDATION_FAILED", "active");
  const id = idField(context.req.param("id"));
  await updateAccount(context.env.DB, context.get("actor"), id, {
    active: input.active,
    password: input.password === undefined ? undefined : passwordField(input.password),
    roles: input.roles === undefined ? undefined : roleFields(input.roles),
    staffId: input.staffId == null ? input.staffId : idField(input.staffId, "staffId"),
  }, context.get("requestId"), candidate(context));
  return context.body(null, 204);
});

accountRoutes.post("/:id/reset-password", requireLocalPhaseTwo, sameOrigin, admin, async (context) => {
  const input = await jsonObject(context.req.raw, ["password"]);
  await resetPassword(context.env.DB, context.get("actor"), idField(context.req.param("id")),
    passwordField(input.password), context.get("requestId"), candidate(context));
  return context.body(null, 204);
});

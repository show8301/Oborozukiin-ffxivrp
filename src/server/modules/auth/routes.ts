import { validNewPassword } from "../../../shared/password-policy";
import { Hono } from "hono";
import { ApiError, requireLocalPhaseTwo, sameOrigin } from "../../http/api";
import type { AppEnv, Role } from "../../http/api";
import { idField, jsonObject, textField } from "../../http/validation";
import { ROLES } from "./repository";
import { changePassword, createAccount, listAccounts, login, logout, resetPassword, updateAccount } from "./service";
import { clearSession, publicActor, requireSession, setSession } from "./session";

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
  // Local requests all share the loopback limit. Never accept a caller-supplied forwarded IP.
  const result = await login(context.env.DB, username, password, "loopback");
  setSession(context, result.token);
  return context.json({ data: { mustChangePassword: result.mustChangePassword } });
});

authRoutes.get("/me", requireLocalPhaseTwo, limited, (context) =>
  context.json({ data: publicActor(context.get("actor")) }),
);

authRoutes.post("/logout", requireLocalPhaseTwo, sameOrigin, limited, async (context) => {
  await logout(context.env.DB, context.get("actor"));
  clearSession(context);
  return context.body(null, 204);
});

authRoutes.post("/change-password", requireLocalPhaseTwo, sameOrigin, limited, async (context) => {
  const input = await jsonObject(context.req.raw, ["currentPassword", "newPassword"]);
  await changePassword(context.env.DB, context.get("actor"), textField(input.currentPassword, "currentPassword", 1, 256),
    passwordField(input.newPassword, "newPassword"), context.get("requestId"));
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
  }, context.get("requestId"));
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
  }, context.get("requestId"));
  return context.body(null, 204);
});

accountRoutes.post("/:id/reset-password", requireLocalPhaseTwo, sameOrigin, admin, async (context) => {
  const input = await jsonObject(context.req.raw, ["password"]);
  await resetPassword(context.env.DB, context.get("actor"), idField(context.req.param("id")),
    passwordField(input.password), context.get("requestId"));
  return context.body(null, 204);
});

import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { MiddlewareHandler } from "hono";
import { ApiError, isLocalPhaseTwo } from "../../http/api";
import type { Actor, ApiContext, AppEnv, Role } from "../../http/api";
import { digest } from "./password";
import { findActor, findActorWithPassword } from "./repository";

function cookieName(context: ApiContext) {
  return isLocalPhaseTwo(context) ? "oborozuki_local_session" : "__Host-oborozuki_session";
}

function cookieOptions(context: ApiContext) {
  return { path: "/", httpOnly: true, sameSite: "Lax" as const, secure: !isLocalPhaseTwo(context) };
}

export function setSession(context: ApiContext, token: string) {
  setCookie(context, cookieName(context), token, { ...cookieOptions(context), maxAge: 86_400 });
}

export function clearSession(context: ApiContext) {
  deleteCookie(context, cookieName(context), cookieOptions(context));
}

export async function readActor(context: ApiContext, includePassword = false) {
  const token = getCookie(context, cookieName(context));
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const tokenHash = await digest(token);
  if (!includePassword) return findActor(context.env.DB, tokenHash, Date.now());
  const session = await findActorWithPassword(context.env.DB, tokenHash, Date.now());
  if (session) context.set("passwordHash", session.passwordHash);
  return session?.actor ?? null;
}

export function requireSession(options: { role?: Role; allowPasswordChange?: boolean; includePassword?: boolean } = {}): MiddlewareHandler<AppEnv> {
  return async (context, next) => {
    const actor = await readActor(context, options.includePassword);
    if (!actor) throw new ApiError("UNAUTHENTICATED");
    if (actor.mustChangePassword && !options.allowPasswordChange) throw new ApiError("PASSWORD_CHANGE_REQUIRED");
    if (options.role && !actor.roles.includes(options.role)) throw new ApiError("FORBIDDEN");
    if (options.role === "STAFF" && !actor.staffId) throw new ApiError("FORBIDDEN");
    context.set("actor", actor);
    await next();
  };
}

export function publicActor(actor: Actor) {
  return {
    id: actor.id, username: actor.username, staffId: actor.staffId, roles: actor.roles,
    mustChangePassword: actor.mustChangePassword, expiresAt: actor.expiresAt, payrollManager:!!actor.payrollManager,
  };
}

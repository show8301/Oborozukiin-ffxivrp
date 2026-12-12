// Separate, temporary Staging entry. Not imported by the ordinary Worker.
import previous from "./canvas-pbkdf2";
import { isStagingValidation } from "../http/api";
import { Hono } from "hono";
import type { AppEnv } from "../http/api";
import { hashPassword, passwordTestIterations, verifyPassword } from "../modules/auth/password";
import { profileDatabase } from "./request-profile";

type Env = Parameters<typeof previous.fetch>[1];
const gate = new Hono<AppEnv>().all("*", c => c.json({ allowed: isStagingValidation(c) }));
export default { async fetch(request: Request, env: Env, ctx: ExecutionContext) {
  const allowed = await (await gate.fetch(request, env, ctx)).json<{ allowed: boolean }>();
  if (!allowed.allowed) return previous.fetch(request, env, ctx);
  const url = new URL(request.url);
  if (url.pathname === "/__validation/kdf-pair" && request.method === "POST") {
    const { hash } = await request.json<{ hash: string }>();
    const point = passwordTestIterations(env.KDF_TEST_ITERATIONS);
    if (!point) return new Response(null, { status: 503 });
    const matched = await verifyPassword("Synthetic1!", hash, point);
    await hashPassword("Synthetic2!", point);
    return Response.json({ data: { matched } });
  }
  if (!url.pathname.startsWith("/api/")) return previous.fetch(request, env, ctx);
  const { db, calls } = profileDatabase(env.DB);
  const started = Date.now();
  const response = await previous.fetch(request, { ...env, DB: db }, ctx);
  const headers = new Headers(response.headers);
  // Elapsed time includes D1 waits: never label this CPU time. No identities/SQL/secrets.
  headers.set("X-Validation-Profile", JSON.stringify({ elapsedMs: Date.now() - started, calls }));
  return new Response(response.body, { status: response.status, headers });
} };

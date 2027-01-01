import {cutoverRoutes} from './modules/guest/cutover';
import { guestRoutes } from './modules/guest/routes';
import { publicMetadata } from '../shared/public-metadata';
import { publicHead } from './http/public-head';
import { payrollRoutes } from './modules/payroll/routes';
import { adminOrderRoutes,adminCustomerRoutes,publicRankingRoutes } from './modules/pos/admin-routes';
import { posRoutes } from './modules/pos/routes';
import { adminScheduleRoutes,ownScheduleRoutes,dutyRoutes,publicScheduleRoutes } from './modules/schedules/routes';
import { Hono } from "hono";
import { TrieRouter } from "hono/router/trie-router";
import { ApiError, apiHeaders, errorResponse } from "./http/api";
import type { AppEnv } from "./http/api";
import { accountRoutes, authRoutes } from "./modules/auth/routes";
import { healthRoutes } from "./modules/health/routes";
import { adminMediaRoutes, mediaRoutes, ownMediaRoutes, menuMediaRoutes } from "./modules/media/routes";
import { cleanupMedia } from "./modules/media/service";
import { hostedCleanupConfigured } from './http/production';
import type { ProductionSettings } from './http/production';
import { securityHeaders } from './http/security-headers';
import { adminStaffRoutes, ownStaffRoutes, publicStaffRoutes } from "./modules/staff/routes";

import { adminMenuRoutes, publicMenuRoutes } from "./modules/menu/routes";

export const app = new Hono<AppEnv>();
app.use('*', securityHeaders);
app.use("/api/*", apiHeaders);
app.route("/api/health", healthRoutes);
app.route("/api/payroll", payrollRoutes);
app.route("/api/admin/cutover", cutoverRoutes);
app.route("/api/guest", guestRoutes);
app.route("/api/pos", posRoutes);
app.route("/api/admin/orders", adminOrderRoutes);
app.route("/api/admin/customers", adminCustomerRoutes);
app.route("/api/public/rankings", publicRankingRoutes);
app.route("/api/admin/schedules",adminScheduleRoutes);
app.route("/api/staff-portal/schedules",ownScheduleRoutes);
app.route("/api/public/duty",dutyRoutes);
app.route("/api/public/next-business-date",publicScheduleRoutes);
app.route("/api/public/menu", publicMenuRoutes);
app.route("/api/admin/menu", adminMenuRoutes);
app.route("/api/admin/menu/items", menuMediaRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/admin/users", accountRoutes);
app.route("/api/public/staff", publicStaffRoutes);
app.route("/api/admin/staff", adminStaffRoutes);
app.route("/api/admin/staff", adminMediaRoutes);
app.route("/api/staff-portal", ownStaffRoutes);
app.route("/api/staff-portal", ownMediaRoutes);
app.route("/api/media", mediaRoutes);

const methods = new TrieRouter<string>();
for (const { method, path } of app.routes) {
  if (method !== "ALL") methods.add("ALL", path, method);
}

app.notFound(async (context) => {
  const { method, path } = context.req;
  if (path === "/api" || path.startsWith("/api/")) {
    const allow = new Set(methods.match("GET", path)[0].map(([registered]) => registered));
    if (allow.has("GET")) allow.add("HEAD");
    if (allow.size > 0 && !allow.has(method)) {
      context.header("Allow", [...allow].sort().join(", "));
      return errorResponse(context, new ApiError("METHOD_NOT_ALLOWED"));
    }
    return errorResponse(context, new ApiError("NOT_FOUND"));
  }

  if (method === 'GET' || method === 'HEAD') {
    const url = new URL(context.req.url);
    const metadata = publicMetadata(url);
    if (metadata) {
      const shell = await context.env.STATIC_CONTENT.fetch(new URL('/', url));
      if (!shell.ok) return shell;
      const page = publicHead(shell, metadata);
      return method === 'HEAD' ? new Response(null, page) : page;
    }
  }

  const fetchMode = context.req.header("Sec-Fetch-Mode");
  const isNavigation = fetchMode === "navigate" ||
    (fetchMode === undefined && context.req.header("Accept")?.includes("text/html"));
  if ((method === "GET" || method === "HEAD") && isNavigation && !path.startsWith("/assets/")) {
    return context.env.STATIC_CONTENT.fetch(new URL("/", context.req.url), { method });
  }
  return context.text("找不到此資源", 404);
});

app.onError((error, context) => {
  if (error instanceof ApiError) return errorResponse(context, error);
  console.error("API request failed", { requestId: context.get("requestId") });
  return errorResponse(context, new ApiError("INTERNAL_ERROR"));
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: WorkerEnv) {
    if (env.LOCAL_PHASE_TWO !== "enabled" && !hostedCleanupConfigured(env as ProductionSettings)) return;
    const result = await cleanupMedia(env.DB, env.ASSETS_BUCKET);
    console.info("Media cleanup", result);
  },
};

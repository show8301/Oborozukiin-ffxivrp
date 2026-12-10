import { Hono } from "hono";

export const healthRoutes = new Hono().get("/", (context) =>
  context.json({ data: { status: "ok" } }),
);

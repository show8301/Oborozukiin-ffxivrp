import { expect, it } from "vitest";
import { app } from "../../src/server";

it("does not accept mutation requests at the health route", async () => {
  const response = await app.request("/api/health", { method: "POST" });

  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("GET, HEAD");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(await response.json()).toMatchObject({
    error: {
      code: "METHOD_NOT_ALLOWED",
      requestId: response.headers.get("x-request-id"),
    },
  });
});

it("keeps unregistered paths at 404", async () => {
  const response = await app.request("/api/missing", { method: "POST" });
  expect(response.status).toBe(404);
  expect(response.headers.get("allow")).toBeNull();
});

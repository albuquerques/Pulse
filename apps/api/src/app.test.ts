import { VERSION } from "@pulse/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();

// The unit tests must not need a database: only the e2e run does.
vi.mock("./db.ts", () => ({
  getPool: () => ({ query }),
  registerTypeParsers: () => {},
}));

const { app } = await import("./app.ts");

describe("GET /api/health", () => {
  beforeEach(() => {
    query.mockReset();
  });

  it("answers ok with the version from @pulse/core and the database state", async () => {
    query.mockResolvedValue({ rows: [{ migrations: 1 }] });

    const response = await app.request("/api/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      version: VERSION,
      db: "ok",
      migrations: 1,
    });
  });

  it("answers 503 when the database does not respond", async () => {
    query.mockRejectedValue(new Error("ECONNREFUSED"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await app.request("/api/health");

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ ok: false, db: "unreachable" });
  });

  it("404s on an unknown route", async () => {
    const response = await app.request("/api/nope");

    expect(response.status).toBe(404);
  });
});

describe("GET /api/live", () => {
  it("answers without touching the database", async () => {
    const response = await app.request("/api/live");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, version: VERSION });
    expect(query).not.toHaveBeenCalled();
  });
});

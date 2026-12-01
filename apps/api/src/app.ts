import { VERSION } from "@pulse/core";
import { Hono } from "hono";
import { getPool } from "./db.ts";

export const app = new Hono();

/**
 * Liveness only: is the process up? No database round-trip on purpose.
 *
 * This is what Fly's health check polls. Pointing that check at /api/health
 * instead would query Neon every 30 s, which keeps its compute from ever
 * suspending — roughly 180 CU-hours a month against the 100 the free plan
 * gives. The probe must not be the thing that runs up the bill.
 */
app.get("/api/live", (c) => c.json({ ok: true, version: VERSION }));

/**
 * Reports the running version and whether the database answers.
 *
 * The version comes from @pulse/core, which is what proves the packages are
 * wired together: if core stops building, this breaks. The database round-trip
 * is what makes this endpoint worth having in production — a machine that boots
 * but cannot reach Neon is not healthy, and we want to know from the outside.
 */
app.get("/api/health", async (c) => {
  try {
    const { rows } = await getPool().query<{ migrations: number }>(
      "select count(*) as migrations from schema_migrations",
    );
    // count(*) is int8; the D10 parser already turned it into a number.
    return c.json({ ok: true, version: VERSION, db: "ok", migrations: rows[0]?.migrations ?? 0 });
  } catch (cause) {
    console.error("health: database unreachable", cause);
    return c.json({ ok: false, version: VERSION, db: "unreachable" }, 503);
  }
});

export type App = typeof app;

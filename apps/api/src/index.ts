import { readFileSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { app } from "./app.ts";
import { registerTypeParsers } from "./db.ts";

const port = Number(process.env.PORT ?? 8787);

// D10: before the first query, never per query.
registerTypeParsers();

/**
 * In production the API also serves the built web app, so the interface and
 * /api/* come from one origin by construction — no proxy, no rewrite rule, no
 * CORS, and the session cookie in T4 simply works. WEB_DIST is set in the
 * image; locally the Vite dev server does this instead.
 */
const webDist = process.env.WEB_DIST;
if (webDist !== undefined && webDist !== "") {
  app.use("/*", serveStatic({ root: webDist }));

  // SPA fallback: a path the client router owns still gets index.html. Read once
  // at boot — the file cannot change while the machine runs. /api/* is excluded
  // so an unknown endpoint stays a JSON 404 instead of answering with the page.
  const indexHtml = readFileSync(join(webDist, "index.html"), "utf8");
  app.notFound((c) =>
    c.req.path.startsWith("/api/") ? c.json({ error: "not found" }, 404) : c.html(indexHtml, 200),
  );
}

serve({ fetch: app.fetch, port, hostname: "0.0.0.0" });
console.log(`pulse api on http://0.0.0.0:${port}`);

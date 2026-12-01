import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { registerTypeParsers } from "./db.ts";

/**
 * Applies every .sql file in migrations/ once, in filename order, inside a
 * transaction each. Run from Fly's release_command, before the new machine
 * takes traffic.
 *
 * Uses DATABASE_URL_DIRECT when present: Neon's pooled endpoint goes through
 * PgBouncer, which does not support the session-level statements DDL needs.
 */
const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "../migrations");

async function main(): Promise<void> {
  registerTypeParsers();

  const connectionString = process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
  if (connectionString === undefined || connectionString === "") {
    throw new Error("set DATABASE_URL_DIRECT (preferred) or DATABASE_URL");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query(`
      create table if not exists schema_migrations (
        name       text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const { rows } = await client.query<{ name: string }>("select name from schema_migrations");
    const applied = new Set(rows.map((row) => row.name));

    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
    let count = 0;

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(join(MIGRATIONS_DIR, file), "utf8");

      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (cause) {
        await client.query("rollback");
        throw new Error(`migration ${file} failed`, { cause });
      }

      console.log(`applied ${file}`);
      count += 1;
    }

    console.log(count === 0 ? "migrations: nothing to apply" : `migrations: applied ${count}`);
  } finally {
    await client.end();
  }
}

await main();

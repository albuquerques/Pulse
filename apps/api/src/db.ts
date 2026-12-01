import { Pool, types } from "pg";

/**
 * D10: register the type parsers once, at boot, instead of remembering to cast
 * in every query. The T0 prototype lost an event to exactly this — the driver
 * turned a `date` column into a JS Date, the event stayed in the log and
 * vanished from the day's projection, with no error anywhere.
 */
export function registerTypeParsers(): void {
  // date (OID 1082) stays the YYYY-MM-DD string the event carries.
  types.setTypeParser(types.builtins.DATE, (value) => value);
  // int8 / bigserial (OID 20) comes back as a string by default, which sorts
  // lexicographically and breaks from the tenth event on.
  types.setTypeParser(types.builtins.INT8, (value) => Number(value));
}

let pool: Pool | undefined;

/**
 * The pooled connection the app uses. Lazy so importing this module in a test
 * does not open a socket.
 */
export function getPool(): Pool {
  if (pool === undefined) {
    const connectionString = process.env.DATABASE_URL;
    if (connectionString === undefined || connectionString === "") {
      throw new Error("DATABASE_URL is not set");
    }
    pool = new Pool({ connectionString, max: 8, connectionTimeoutMillis: 5_000 });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

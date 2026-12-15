import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;

const g = globalThis as unknown as { __artisetPool?: Pool; __artisetDb?: DB };

export function getDb(): DB {
  if (!g.__artisetDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    g.__artisetPool = new Pool({ connectionString: url, max: 10 });
    g.__artisetDb = drizzle(g.__artisetPool, { schema });
  }
  return g.__artisetDb;
}

export async function closeDb() {
  await g.__artisetPool?.end();
  g.__artisetPool = undefined;
  g.__artisetDb = undefined;
}

export { schema };

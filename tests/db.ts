import { config } from "dotenv";
config({ path: ".env", quiet: true });
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.LOCAL_STORAGE_DIR = "./.test-storage";

import { sql } from "drizzle-orm";
import { getDb, closeDb } from "@/db";

export const db = () => getDb();
export { closeDb };

export async function resetDb() {
  await getDb().execute(
    sql.raw("truncate table purchase_items, orders, ready_kits, kit_types, components, component_types, tags, settings restart identity cascade"),
  );
}

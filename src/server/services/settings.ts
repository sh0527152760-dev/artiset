import "server-only";
import { getDb, type DB } from "@/db";
import { settings } from "@/db/schema";
import { badRequest } from "@/server/http";
import { isSettingKey, settingSchemas, type SettingKey } from "@/lib/settings";
import { getSetting } from "./catalog";

export { getSetting };

export async function setSetting(key: string, value: unknown, db: DB = getDb()) {
  if (!isSettingKey(key)) throw badRequest("מפתח הגדרה לא מוכר");
  const parsed = settingSchemas[key as SettingKey].parse(value);
  await db
    .insert(settings)
    .values({ key, value: parsed })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed, updated_at: new Date() } });
  return parsed;
}

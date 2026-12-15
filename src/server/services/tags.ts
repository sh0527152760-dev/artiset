import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { components, readyKits, tags } from "@/db/schema";
import { badRequest, conflict, notFound } from "@/server/http";
import { parsePatch, tagInput } from "@/lib/validation";
import type { z } from "zod";

export async function listTags(db: DB = getDb()) {
  return db.select().from(tags).orderBy(asc(tags.group), asc(tags.sort_order), asc(tags.name));
}

export async function createTag(input: z.infer<typeof tagInput>, db: DB = getDb()) {
  const data = tagInput.parse(input);
  const existing = await db.select().from(tags).where(and(eq(tags.group, data.group), eq(tags.name, data.name)));
  if (existing.length) return existing[0]; // creating from a form twice must not duplicate
  const [max] = await db
    .select({ m: sql<number>`coalesce(max(${tags.sort_order}), 0)` })
    .from(tags)
    .where(eq(tags.group, data.group));
  const [row] = await db
    .insert(tags)
    .values({ ...data, sort_order: data.sort_order ?? Number(max.m) + 10 })
    .returning();
  return row;
}

export async function updateTag(id: string, input: unknown, db: DB = getDb()) {
  const data = parsePatch(tagInput, input);
  const [cur] = await db.select().from(tags).where(eq(tags.id, id));
  if (!cur) throw notFound("התגית לא נמצאה");
  if (data.group && data.group !== cur.group && cur.group === "color") {
    const [used] = await db.select({ n: sql<number>`count(*)` }).from(components).where(eq(components.color_tag_id, id));
    if (Number(used.n) > 0) throw conflict("צבע זה משמש במאגרי צבעים ולא ניתן להעביר אותו לקבוצה אחרת");
  }
  const [row] = await db.update(tags).set({ ...data, updated_at: new Date() }).where(eq(tags.id, id)).returning();
  return row;
}

/** Delete a tag. Colors used by color pools cannot be deleted; other tags are removed from arrays. */
export async function deleteTag(id: string, db: DB = getDb()) {
  return db.transaction(async (tx) => {
    const [cur] = await tx.select().from(tags).where(eq(tags.id, id));
    if (!cur) throw notFound("התגית לא נמצאה");
    const [used] = await tx
      .select({ n: sql<number>`count(*)` })
      .from(components)
      .where(sql`${components.color_tag_id} = ${id} or ${id} = any(coalesce(${components.base_color_ids}, '{}'::uuid[]))`);
    if (Number(used.n) > 0) throw conflict("צבע זה משמש במאגר צבעים. יש לבטל את סימונו במאגר במקום למחוק");
    await tx.update(components).set({ tag_ids: sql`array_remove(${components.tag_ids}, ${id}::uuid)` });
    await tx.update(readyKits).set({ tag_ids: sql`array_remove(${readyKits.tag_ids}, ${id}::uuid)` });
    await tx.delete(tags).where(eq(tags.id, id));
  });
}

export async function reorderTags(ids: string[], db: DB = getDb()) {
  if (new Set(ids).size !== ids.length) throw badRequest("מזהים כפולים");
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(tags).set({ sort_order: (i + 1) * 10 }).where(eq(tags.id, id));
  });
}

export async function assertTagsExist(ids: string[], db: DB, group?: string) {
  if (!ids.length) return;
  const rows = await db.select({ id: tags.id, group: tags.group }).from(tags).where(inArray(tags.id, ids));
  if (rows.length !== new Set(ids).size) throw badRequest("תגית לא קיימת");
  if (group && rows.some((r) => r.group !== group)) throw badRequest("יש לבחור צבע מהרשימה המרכזית");
}

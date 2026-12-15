import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { componentTypes, components, kitTypes, readyKits, tags } from "@/db/schema";
import { badRequest, conflict, notFound } from "@/server/http";
import { assertTagsExist } from "./tags";
import {
  bulkComponentsInput,
  bulkEditInput,
  colorPoolInput,
  componentInput,
  componentPatch,
  componentTypeInput,
  parsePatch,
} from "@/lib/validation";
import type { z } from "zod";
import type { ComponentSize } from "@/lib/types";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Conn = DB | Tx;

// ---------------------------------------------------------------- component types (pools)

export async function listComponentTypes(db: DB = getDb()) {
  const rows = await db
    .select({
      t: componentTypes,
      count: sql<number>`(select count(*) from ${components} c where c.type_id = ${componentTypes.id} and not c.is_hidden and (c.color_tag_id is null or c.is_available))`,
    })
    .from(componentTypes)
    .orderBy(asc(componentTypes.sort_order), asc(componentTypes.name));
  return rows.map((r) => ({ ...r.t, item_count: Number(r.count) }));
}

export async function getComponentType(id: string, db: DB = getDb()) {
  const [row] = await db.select().from(componentTypes).where(eq(componentTypes.id, id));
  if (!row) throw notFound("המאגר לא נמצא");
  return row;
}

export async function createComponentType(input: unknown, db: DB = getDb()) {
  const data = componentTypeInput.parse(input);
  const [max] = await db.select({ m: sql<number>`coalesce(max(${componentTypes.sort_order}), 0)` }).from(componentTypes);
  const [row] = await db
    .insert(componentTypes)
    .values({ ...data, sort_order: data.sort_order ?? Number(max.m) + 10 })
    .returning();
  return row;
}

export async function updateComponentType(id: string, input: unknown, db: DB = getDb()) {
  const data = parsePatch(componentTypeInput, input);
  const cur = await getComponentType(id, db);
  if (data.display_type && data.display_type !== cur.display_type) {
    const [n] = await db.select({ n: sql<number>`count(*)` }).from(components).where(eq(components.type_id, id));
    const becomesColor = data.display_type === "color_symbol" || cur.display_type === "color_symbol";
    if (becomesColor && Number(n.n) > 0)
      throw conflict("לא ניתן להמיר מאגר עם פריטים ממאגר צבעים לסוג אחר או להפך");
  }
  const [row] = await db
    .update(componentTypes)
    .set({ ...data, updated_at: new Date() })
    .where(eq(componentTypes.id, id))
    .returning();
  return row;
}

export async function deleteComponentType(id: string, db: DB = getDb()) {
  await getComponentType(id, db);
  const [n] = await db.select({ n: sql<number>`count(*)` }).from(components).where(eq(components.type_id, id));
  if (Number(n.n) > 0) throw conflict("לא ניתן למחוק מאגר שיש בו פריטים. אפשר להסתיר אותו");
  const [k] = await db.select({ n: sql<number>`count(*)` }).from(kitTypes).where(sql`${kitTypes.fields}::text like ${"%" + id + "%"}`);
  if (Number(k.n) > 0) throw conflict("המאגר משמש בסוג ערכה");
  await db.delete(componentTypes).where(eq(componentTypes.id, id));
}

export async function reorder(table: "component_types" | "components", ids: string[], db: DB = getDb()) {
  if (new Set(ids).size !== ids.length) throw badRequest("מזהים כפולים");
  const t = table === "components" ? components : componentTypes;
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(t).set({ sort_order: (i + 1) * 10 }).where(eq(t.id, id));
  });
}

// ---------------------------------------------------------------- components

/** Where a component or size id is referenced (kit type definitions, ready kits). */
export async function referenceCount(id: string, db: Conn) {
  const like = `%${id}%`;
  const [k] = await db.select({ n: sql<number>`count(*)` }).from(kitTypes).where(sql`${kitTypes.fields}::text like ${like}`);
  const [r] = await db
    .select({ n: sql<number>`count(*)` })
    .from(readyKits)
    .where(sql`${readyKits.selections}::text like ${like}`);
  return Number(k.n) + Number(r.n);
}

async function nextSort(typeId: string, db: Conn) {
  const [m] = await db
    .select({ m: sql<number>`coalesce(max(${components.sort_order}), 0)` })
    .from(components)
    .where(eq(components.type_id, typeId));
  return Number(m.m) + 10;
}

function assertNotColorPool(type: { display_type: string }) {
  if (type.display_type === "color_symbol")
    throw badRequest("במאגר צבעים לא יוצרים פריטים ידנית. יש לסמן צבעים מהרשימה המרכזית");
}

export type ListFilters = { q?: string; tag_id?: string; availability?: "available" | "unavailable" | "hidden" | "all" };

export async function listComponents(typeId: string, f: ListFilters = {}, db: DB = getDb()) {
  const conds = [eq(components.type_id, typeId)];
  if (f.q) conds.push(sql`(coalesce(${components.name}, '') ilike ${"%" + f.q + "%"} or coalesce(${components.text}, '') ilike ${"%" + f.q + "%"})`);
  if (f.tag_id) conds.push(sql`${f.tag_id}::uuid = any(${components.tag_ids})`);
  if (f.availability === "available") conds.push(and(eq(components.is_available, true), eq(components.is_hidden, false))!);
  if (f.availability === "unavailable") conds.push(eq(components.is_available, false));
  if (f.availability === "hidden") conds.push(eq(components.is_hidden, true));
  const rows = await db
    .select({ c: components, color_name: tags.name })
    .from(components)
    .leftJoin(tags, eq(tags.id, components.color_tag_id))
    .where(and(...conds))
    .orderBy(asc(components.sort_order), asc(components.created_at));
  return rows.map((r) => ({ ...r.c, name: r.c.name ?? r.color_name ?? "" }));
}

export async function getComponent(id: string, db: Conn = getDb()) {
  const [row] = await db.select().from(components).where(eq(components.id, id));
  if (!row) throw notFound("הפריט לא נמצא");
  return row;
}

/** Sizes that were removed must not be referenced anywhere: they should be disabled instead. */
async function assertRemovedSizesUnused(before: ComponentSize[], after: ComponentSize[], db: Conn) {
  const keep = new Set(after.map((s) => s.id));
  for (const s of before) {
    if (!keep.has(s.id) && (await referenceCount(s.id, db)) > 0)
      throw conflict(`המידה "${s.label}" בשימוש. אפשר להשבית אותה במקום למחוק`);
  }
}

async function validateComponentData(
  type: { display_type: string },
  data: { name?: string | null; text?: string | null; tag_ids?: string[]; base_color_ids?: string[] | null },
  db: Conn,
) {
  if (type.display_type === "text") {
    if (!data.text?.trim() && !data.name?.trim()) throw badRequest("יש להזין טקסט");
  } else if (data.name !== undefined && !data.name?.trim()) throw badRequest("יש להזין שם");
  if (data.tag_ids) await assertTagsExist(data.tag_ids, db as DB);
  if (data.base_color_ids) await assertTagsExist(data.base_color_ids, db as DB, "color");
}

export async function createComponent(input: unknown, db: DB = getDb()) {
  const data = componentInput.parse(input);
  const type = await getComponentType(data.type_id, db);
  assertNotColorPool(type);
  await validateComponentData(type, data, db);
  const [row] = await db
    .insert(components)
    .values({ ...data, color_tag_id: null, sort_order: data.sort_order ?? (await nextSort(data.type_id, db)) })
    .returning();
  return row;
}

export async function updateComponent(id: string, input: unknown, db: DB = getDb()) {
  const data = parsePatch(componentPatch, input);
  return db.transaction(async (tx) => {
    const cur = await getComponent(id, tx);
    const type = await getComponentType(cur.type_id, db);
    if (type.display_type === "color_symbol") {
      // color items: only price/cost/availability/base colors are editable
      const allowed = ["price", "cost", "is_available", "base_color_ids", "sort_order"];
      if (Object.keys(data).some((k) => !allowed.includes(k)))
        throw badRequest("במאגר צבעים ניתן לערוך רק מחיר, עלות, זמינות ובסיס");
    }
    await validateComponentData(type, { ...data, name: data.name === undefined ? undefined : data.name }, tx);
    if (data.sizes) await assertRemovedSizesUnused(cur.sizes, data.sizes, tx);
    const [row] = await tx
      .update(components)
      .set({ ...data, updated_at: new Date() })
      .where(eq(components.id, id))
      .returning();
    return row;
  });
}

/** Duplicate a regular item. Sizes get new ids (ids are never shared or recycled). */
export async function duplicateComponent(id: string, db: DB = getDb()) {
  const cur = await getComponent(id, db);
  const type = await getComponentType(cur.type_id, db);
  assertNotColorPool(type);
  const { id: _omit, created_at: _c, updated_at: _u, ...rest } = cur;
  void _omit;
  void _c;
  void _u;
  const [row] = await db
    .insert(components)
    .values({
      ...rest,
      name: cur.name ? `${cur.name} (עותק)` : cur.name,
      sizes: cur.sizes.map((s) => ({ ...s, id: crypto.randomUUID() })),
      sort_order: await nextSort(cur.type_id, db),
    })
    .returning();
  return row;
}

/** Delete only if never referenced; otherwise hide / mark unavailable (§3.2). */
export async function deleteComponent(id: string, db: DB = getDb()) {
  const cur = await getComponent(id, db);
  if (cur.color_tag_id) throw badRequest("במאגר צבעים מבטלים סימון במקום למחוק");
  const ids = [id, ...cur.sizes.map((s) => s.id)];
  for (const x of ids) if ((await referenceCount(x, db)) > 0) throw conflict("הפריט בשימוש. אפשר להסתיר אותו או לבטל זמינות");
  await db.delete(components).where(eq(components.id, id));
}

/**
 * Bulk create (bulk upload, bulk sentences). Each item carries a client-generated id,
 * so a retry never creates duplicates: existing ids are reported as "exists".
 */
export async function bulkCreateComponents(input: unknown, db: DB = getDb()) {
  const data = bulkComponentsInput.parse(input);
  const type = await getComponentType(data.type_id, db);
  assertNotColorPool(type);
  const results: { id: string; status: "created" | "exists" | "error"; error?: string }[] = [];
  let sort = await nextSort(data.type_id, db);
  for (const item of data.items) {
    try {
      await validateComponentData(type, item, db);
      const inserted = await db
        .insert(components)
        .values({ ...item, type_id: data.type_id, color_tag_id: null, sort_order: item.sort_order ?? sort })
        .onConflictDoNothing({ target: components.id })
        .returning({ id: components.id });
      if (inserted.length) {
        sort += 10;
        results.push({ id: item.id, status: "created" });
      } else {
        const [ex] = await db.select({ type_id: components.type_id }).from(components).where(eq(components.id, item.id));
        results.push(
          ex?.type_id === data.type_id
            ? { id: item.id, status: "exists" }
            : { id: item.id, status: "error", error: "מזהה תפוס" },
        );
      }
    } catch (e) {
      results.push({ id: item.id, status: "error", error: (e as Error).message });
    }
  }
  return results;
}

/** Names that already exist in the pool (case-insensitive) — for the "possible duplicate" warning. */
export async function existingNames(typeId: string, names: string[], db: DB = getDb()) {
  if (!names.length) return [];
  const lower = names.map((n) => n.trim().toLowerCase());
  const rows = await db
    .select({ name: components.name, text: components.text })
    .from(components)
    .where(eq(components.type_id, typeId));
  const have = new Set(rows.flatMap((r) => [r.name, r.text]).filter(Boolean).map((x) => x!.trim().toLowerCase()));
  return names.filter((_, i) => have.has(lower[i]));
}

/** Bulk edit existing items: price, cost, availability, tags, hide (§6.2). */
export async function bulkEditComponents(input: unknown, db: DB = getDb()) {
  const { ids, set } = bulkEditInput.parse(input);
  const tagIds = [...(set.add_tag_ids ?? []), ...(set.remove_tag_ids ?? [])];
  await assertTagsExist(tagIds, db);
  return db.transaction(async (tx) => {
    const patch: Record<string, unknown> = { updated_at: new Date() };
    if (set.price !== undefined) patch.price = set.price;
    if (set.cost !== undefined) patch.cost = set.cost;
    if (set.is_available !== undefined) patch.is_available = set.is_available;
    if (set.is_hidden !== undefined) patch.is_hidden = set.is_hidden;
    const updated = await tx.update(components).set(patch).where(inArray(components.id, ids)).returning({ id: components.id, color: components.color_tag_id });
    // color items never carry regular tags or hidden flag semantics
    const regular = updated.filter((u) => !u.color).map((u) => u.id);
    for (const t of set.add_tag_ids ?? [])
      if (regular.length)
        await tx
          .update(components)
          .set({ tag_ids: sql`case when ${t}::uuid = any(${components.tag_ids}) then ${components.tag_ids} else array_append(${components.tag_ids}, ${t}::uuid) end` })
          .where(inArray(components.id, regular));
    for (const t of set.remove_tag_ids ?? [])
      if (regular.length)
        await tx
          .update(components)
          .set({ tag_ids: sql`array_remove(${components.tag_ids}, ${t}::uuid)` })
          .where(inArray(components.id, regular));
    return updated.length;
  });
}

// ---------------------------------------------------------------- color pools

/**
 * Color pools (display_type color_symbol): the admin only marks colors from the central
 * list. One technical row per (pool, color) is created/updated automatically, unique in
 * the DB. Unmarking only disables availability; re-marking restores the same row and id.
 */
export async function saveColorPool(typeId: string, input: unknown, db: DB = getDb()) {
  const { colors } = colorPoolInput.parse(input);
  const type = await getComponentType(typeId, db);
  if (type.display_type !== "color_symbol") throw badRequest("המאגר אינו מאגר צבעים");
  if (new Set(colors.map((c) => c.color_tag_id)).size !== colors.length) throw badRequest("צבע כפול");
  await assertTagsExist(colors.map((c) => c.color_tag_id), db, "color");
  await assertTagsExist(colors.flatMap((c) => c.base_color_ids ?? []), db, "color");

  return db.transaction(async (tx) => {
    let sort = await nextSort(typeId, tx);
    for (const c of colors) {
      const [ex] = await tx
        .select()
        .from(components)
        .where(and(eq(components.type_id, typeId), eq(components.color_tag_id, c.color_tag_id)));
      if (ex) {
        await tx
          .update(components)
          .set({
            is_available: c.selected,
            price: c.price,
            ...(c.cost !== undefined ? { cost: c.cost } : {}),
            ...(c.base_color_ids !== undefined ? { base_color_ids: c.base_color_ids } : {}),
            updated_at: new Date(),
          })
          .where(eq(components.id, ex.id));
      } else if (c.selected) {
        await tx
          .insert(components)
          .values({
            type_id: typeId,
            color_tag_id: c.color_tag_id,
            name: null,
            price: c.price,
            cost: c.cost ?? null,
            base_color_ids: c.base_color_ids ?? null,
            is_available: true,
            sort_order: sort,
          })
          .onConflictDoNothing();
        sort += 10;
      }
    }
    return listComponents(typeId, {}, tx as unknown as DB);
  });
}

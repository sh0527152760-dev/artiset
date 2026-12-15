import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { componentTypes, kitTypes, readyKits, tags } from "@/db/schema";
import { badRequest, conflict, notFound } from "@/server/http";
import { kitTypeInput, parsePatch, readyKitInput, selectionsSchema } from "@/lib/validation";
import { resolveKit } from "@/lib/builder/resolve";
import { priceLine } from "@/lib/pricing/pricing";
import type { KitField, Selections } from "@/lib/types";
import { getSetting, loadComponents, type CatalogComponent } from "./catalog";
import { assertTagsExist } from "./tags";
import { z } from "zod";

// ---------------------------------------------------------------- kit types

/** Semantic checks for dynamic fields beyond the zod shape (§3.3). */
export async function validateFields(fields: KitField[], db: DB, comps?: Map<string, CatalogComponent>) {
  const ids = new Set<string>();
  const types = await db.select().from(componentTypes);
  const typeById = new Map(types.map((t) => [t.id, t]));
  comps ??= await loadComponents(db, { internal: true });
  const colorIds = new Set((await db.select({ id: tags.id }).from(tags).where(eq(tags.group, "color"))).map((t) => t.id));
  const earlier = new Map<string, KitField>();

  const checkMatchRef = (f: KitField, fieldId: string) => {
    if (!earlier.has(fieldId)) throw badRequest(`בשדה "${f.label}": תנאי יכול להתייחס רק לשדה שמופיע לפניו`);
  };

  for (const f of fields) {
    if (ids.has(f.id)) throw badRequest(`מזהה שדה כפול: ${f.id}`);
    ids.add(f.id);
    const needsPool = f.input_type === "component" || (f.input_type === "personalization" && (f.personalization_modes ?? ["pool"]).includes("pool"));
    if (needsPool) {
      if (!f.component_type_id || !typeById.has(f.component_type_id))
        throw badRequest(`בשדה "${f.label}" יש לבחור מאגר`);
    }
    const inPool = (cid: string) => comps!.get(cid)?.type_id === f.component_type_id;
    for (const cid of f.allowed_component_ids ?? [])
      if (!inPool(cid)) throw badRequest(`בשדה "${f.label}": פריט מותר שאינו שייך למאגר`);
    if (f.default_component_id) {
      if (f.input_type !== "component" || !inPool(f.default_component_id))
        throw badRequest(`בשדה "${f.label}": ברירת המחדל אינה שייכת למאגר`);
      if (f.default_size_id && !comps.get(f.default_component_id)!.sizes.some((s) => s.id === f.default_size_id))
        throw badRequest(`בשדה "${f.label}": מידת ברירת המחדל אינה שייכת לפריט`);
    } else if (f.default_size_id) throw badRequest(`בשדה "${f.label}": מידת ברירת מחדל ללא פריט`);
    if (f.input_type === "choice") {
      if (!f.options?.length) throw badRequest(`בשדה "${f.label}" יש להגדיר אפשרויות`);
      if (new Set(f.options.map((o) => o.id)).size !== f.options.length) throw badRequest(`בשדה "${f.label}": אפשרויות כפולות`);
    }
    for (const m of f.conditions?.show_if ?? []) checkMatchRef(f, m.field_id);
    for (const r of f.conditions?.compatibility ?? []) {
      checkMatchRef(f, r.when.field_id);
      for (const cid of r.allowed_component_ids ?? [])
        if (!inPool(cid)) throw badRequest(`בשדה "${f.label}": פריט בתנאי התאמה אינו שייך למאגר`);
      for (const sid of r.allowed_size_ids ?? [])
        if (![...comps.values()].some((c) => c.type_id === f.component_type_id && c.sizes.some((s) => s.id === sid)))
          throw badRequest(`בשדה "${f.label}": מידה בתנאי התאמה אינה שייכת למאגר`);
    }
    if (f.base_color_from_field_id) {
      const src = earlier.get(f.base_color_from_field_id) ?? fields.find((x) => x.id === f.base_color_from_field_id);
      if (!src || src.input_type !== "component" || src.id === f.id)
        throw badRequest(`בשדה "${f.label}": מקור צבע הבסיס חייב להיות שדה רכיב (לולאות)`);
      if (f.input_type !== "component") throw badRequest(`בשדה "${f.label}": צבע בסיס רלוונטי רק לשדה רכיב`);
    }
    if (f.default_base_color_id && !colorIds.has(f.default_base_color_id))
      throw badRequest(`בשדה "${f.label}": צבע בסיס ברירת מחדל חייב להיות מהרשימה המרכזית`);
    earlier.set(f.id, f);
  }
}

export async function listKitTypes(db: DB = getDb()) {
  return db.select().from(kitTypes).orderBy(asc(kitTypes.sort_order), asc(kitTypes.name));
}

export async function getKitType(id: string, db: DB = getDb()) {
  const [row] = await db.select().from(kitTypes).where(eq(kitTypes.id, id));
  if (!row) throw notFound("סוג הערכה לא נמצא");
  return row;
}

export async function createKitType(input: unknown, db: DB = getDb()) {
  const data = kitTypeInput.parse(input);
  await validateFields(data.fields as KitField[], db);
  const [m] = await db.select({ m: sql<number>`coalesce(max(${kitTypes.sort_order}), 0)` }).from(kitTypes);
  const [row] = await db
    .insert(kitTypes)
    .values({ ...data, fields: data.fields as KitField[], sort_order: data.sort_order ?? Number(m.m) + 10 })
    .returning();
  return row;
}

export async function updateKitType(id: string, input: unknown, db: DB = getDb()) {
  const data = parsePatch(kitTypeInput, input);
  await getKitType(id, db);
  if (data.fields) await validateFields(data.fields as KitField[], db);
  const [row] = await db
    .update(kitTypes)
    .set({ ...data, fields: data.fields as KitField[] | undefined, updated_at: new Date() })
    .where(eq(kitTypes.id, id))
    .returning();
  return row;
}

export async function duplicateKitType(id: string, db: DB = getDb()) {
  const cur = await getKitType(id, db);
  const { id: _i, created_at: _c, updated_at: _u, ...rest } = cur;
  void _i;
  void _c;
  void _u;
  const [m] = await db.select({ m: sql<number>`coalesce(max(${kitTypes.sort_order}), 0)` }).from(kitTypes);
  const [row] = await db
    .insert(kitTypes)
    .values({ ...rest, name: `${cur.name} (עותק)`, is_active: false, sort_order: Number(m.m) + 10 })
    .returning();
  return row;
}

export async function deleteKitType(id: string, db: DB = getDb()) {
  await getKitType(id, db);
  const [n] = await db.select({ n: sql<number>`count(*)` }).from(readyKits).where(eq(readyKits.kit_type_id, id));
  if (Number(n.n) > 0) throw conflict("יש ערכות מוכנות מסוג זה. אפשר להסתיר את סוג הערכה");
  await db.delete(kitTypes).where(eq(kitTypes.id, id));
}

// ---------------------------------------------------------------- ready kits

/** Resolve + price a ready kit against the current catalog (admin view). */
export async function evaluateReadyKit(
  rk: { kit_type_id: string; selections: Selections; special_price: number | null; id?: string },
  db: DB = getDb(),
  cache?: { comps?: Map<string, CatalogComponent> },
) {
  const kt = await getKitType(rk.kit_type_id, db);
  const comps = cache?.comps ?? (await loadComponents(db, { internal: true }));
  const pricing = await getSetting("pricing", db);
  const quote = priceLine(
    {
      kitType: kt,
      selections: rk.selections,
      quantity: kt.min_quantity,
      readyKit: { id: rk.id ?? "new", selections: rk.selections, special_price: rk.special_price },
    },
    comps,
    pricing,
    { internal: true },
  );
  return { kitType: kt, quote };
}

/**
 * Normalize selections on save: keep only valid values (resolver output). Publishing
 * requires an orderable combination; drafts may be incomplete.
 */
async function normalizeReadyKit(data: z.infer<typeof readyKitInput>, db: DB) {
  const kt = await getKitType(data.kit_type_id, db);
  const comps = await loadComponents(db, { internal: true });
  const r = resolveKit({ kitType: kt, components: comps, selections: data.selections as Selections, internal: true });
  await assertTagsExist(data.tag_ids, db);
  if (data.is_active) {
    if (!kt.is_active) throw badRequest("לא ניתן לפרסם ערכה מסוג ערכה מוסתר");
    const problems = [...r.errors, ...r.cleared];
    if (problems.length)
      throw badRequest("לא ניתן לפרסם: ההרכבה אינה שלמה או כוללת פריט לא זמין", problems);
  }
  return { ...data, selections: r.selections };
}

export async function listReadyKits(db: DB = getDb()) {
  return db.select().from(readyKits).orderBy(asc(readyKits.sort_order), asc(readyKits.created_at));
}

export async function getReadyKit(id: string, db: DB = getDb()) {
  const [row] = await db.select().from(readyKits).where(eq(readyKits.id, id));
  if (!row) throw notFound("הערכה לא נמצאה");
  return row;
}

export async function createReadyKit(input: unknown, db: DB = getDb()) {
  const data = await normalizeReadyKit(readyKitInput.parse(input), db);
  const [m] = await db.select({ m: sql<number>`coalesce(max(${readyKits.sort_order}), 0)` }).from(readyKits);
  const [row] = await db
    .insert(readyKits)
    .values({ ...data, sort_order: data.sort_order ?? Number(m.m) + 10 })
    .returning();
  return row;
}

export async function updateReadyKit(id: string, input: unknown, db: DB = getDb()) {
  const cur = await getReadyKit(id, db);
  const patch = parsePatch(readyKitInput, input);
  const merged = readyKitInput.parse({ ...cur, ...patch });
  const data = await normalizeReadyKit(merged, db);
  const [row] = await db
    .update(readyKits)
    .set({ ...data, updated_at: new Date() })
    .where(eq(readyKits.id, id))
    .returning();
  return row;
}

/**
 * Duplicate one ready kit, or create a series from a base kit (§6.4). Each copy may
 * override name / images / selections; every copy starts as a draft.
 */
export const seriesInput = z.object({
  copies: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200).optional(),
        images: readyKitInput.shape.images.optional(),
        selections: selectionsSchema.optional(),
      }),
    )
    .min(1)
    .max(50),
});

export async function duplicateReadyKit(id: string, input: unknown, db: DB = getDb()) {
  const { copies } = seriesInput.parse(input ?? { copies: [{}] });
  const base = await getReadyKit(id, db);
  const out = [];
  for (const c of copies) {
    out.push(
      await createReadyKit(
        {
          kit_type_id: base.kit_type_id,
          name: c.name ?? `${base.name} (עותק)`,
          description: base.description,
          images: c.images ?? base.images,
          video: base.video,
          selections: { ...base.selections, ...(c.selections ?? {}) },
          tag_ids: base.tag_ids,
          special_price: base.special_price,
          featured: false,
          is_active: false,
        },
        db,
      ),
    );
  }
  return out;
}

export async function setReadyKitsPublished(ids: string[], published: boolean, db: DB = getDb()) {
  const results: { id: string; ok: boolean; error?: string; details?: unknown }[] = [];
  const rows = await db.select().from(readyKits).where(inArray(readyKits.id, ids));
  for (const r of rows) {
    try {
      await updateReadyKit(r.id, { is_active: published }, db);
      results.push({ id: r.id, ok: true });
    } catch (e) {
      results.push({ id: r.id, ok: false, error: (e as Error).message, details: (e as { details?: unknown }).details });
    }
  }
  return results;
}

export async function deleteReadyKit(id: string, db: DB = getDb()) {
  await getReadyKit(id, db);
  // Orders keep a full snapshot, so deleting a ready kit never changes past orders.
  await db.delete(readyKits).where(eq(readyKits.id, id));
}

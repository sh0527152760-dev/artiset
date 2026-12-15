import "server-only";
import { and, asc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db";
import { orders, purchaseItems } from "@/db/schema";
import { PURCHASE_STATUSES, purchaseCandidates, type PurchaseStatus } from "@/lib/orders";
import { parsePatch } from "@/lib/validation";
import { badRequest, notFound } from "@/server/http";
import { getOrder } from "./orders";
import { loadComponents } from "./catalog";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך לא תקין");
const attrs = z.record(z.string().trim().min(1).max(40), z.string().trim().max(200)).refine((r) => Object.keys(r).length <= 20);
const statusEnum = z.enum(PURCHASE_STATUSES.map((s) => s.id) as [PurchaseStatus, ...PurchaseStatus[]]);
const purchaseUrl = z.string().trim().max(1000).refine((v) => v === "" || /^https?:\/\//.test(v), "קישור לא תקין");

/**
 * Import preview for one or more orders (§8.8): every physical component with the
 * required quantity (per kit × kits), whether it was already imported, and the
 * reference date (confirmed delivery date, else the requested target date).
 */
export async function importPreview(orderIds: string[], db: DB = getDb()) {
  const ids = z.array(z.uuid()).min(1).max(50).parse(orderIds);
  const rows = await db.select().from(orders).where(inArray(orders.id, ids));
  if (!rows.length) throw notFound("הזמנה לא נמצאה");
  const existing = await db.select().from(purchaseItems).where(inArray(purchaseItems.source_order_id, ids));
  return rows.map((o) => ({
    order_id: o.id,
    order_number: o.order_number,
    customer_name: o.customer_name,
    status: o.status,
    reference_date: o.confirmed_delivery_date ?? o.target_date,
    reference_is_confirmed: !!o.confirmed_delivery_date,
    candidates: purchaseCandidates(o.items).map((c) => {
      const ex = existing.find(
        (e) => e.source_order_id === o.id && e.source_item_id === c.source_item_id && e.source_component_id === c.source_component_id,
      );
      return { ...c, existing: ex ? { id: ex.id, quantity: ex.quantity, status: ex.status, required_date: ex.required_date } : null };
    }),
  }));
}

export const importInput = z.object({
  rows: z
    .array(
      z.object({
        order_id: z.uuid(),
        source_item_id: z.string().min(1).max(64),
        source_component_id: z.string().min(1).max(64),
        quantity: z.number().int().min(0).max(10_000_000),
        name: z.string().trim().min(1).max(200),
        attributes: attrs,
        required_date: date,
        purchase_url: purchaseUrl.optional(),
        notes: z.string().trim().max(2000).optional(),
      }),
    )
    .min(1)
    .max(500),
});

/**
 * Create purchase rows from orders. Quantity 0 creates nothing; a component that was
 * already imported is updated, never duplicated (unique source triple). The order
 * itself is never changed. A tassel without a base color is refused.
 */
export async function importFromOrders(input: unknown, db: DB = getDb()) {
  const { rows } = importInput.parse(input);
  const orderIds = [...new Set(rows.map((r) => r.order_id))];
  const os = await db.select().from(orders).where(inArray(orders.id, orderIds));
  let created = 0;
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const r of rows) {
      if (r.quantity === 0) continue;
      const o = os.find((x) => x.id === r.order_id);
      if (!o) throw notFound("הזמנה לא נמצאה");
      const cand = purchaseCandidates(o.items).find(
        (c) => c.source_item_id === r.source_item_id && c.source_component_id === r.source_component_id,
      );
      if (!cand) throw badRequest("רכיב לא קיים בהזמנה");
      if (cand.blocked_reason) throw badRequest(`${cand.name}: ${cand.blocked_reason}`);
      const values = {
        component_id: cand.component_id,
        size_id: cand.size_id,
        name: r.name,
        attributes: r.attributes,
        image: cand.image,
        source_order_id: o.id,
        source_item_id: r.source_item_id,
        source_component_id: r.source_component_id,
        required_quantity: cand.required_quantity,
        quantity: r.quantity,
        required_date: r.required_date,
        purchase_url: r.purchase_url || null,
        notes: r.notes || null,
      };
      const res = await tx
        .insert(purchaseItems)
        .values(values)
        .onConflictDoUpdate({
          target: [purchaseItems.source_order_id, purchaseItems.source_item_id, purchaseItems.source_component_id],
          targetWhere: sql`${purchaseItems.source_order_id} is not null`,
          set: {
            name: values.name,
            attributes: values.attributes,
            quantity: values.quantity,
            required_date: values.required_date,
            ...(r.purchase_url !== undefined ? { purchase_url: values.purchase_url } : {}),
            ...(r.notes !== undefined ? { notes: values.notes } : {}),
            updated_at: new Date(),
          },
        })
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      if (res[0]?.inserted) created++;
      else updated++;
    }
  });
  return { created, updated };
}

export const manualInput = z.object({
  component_id: z.uuid().nullable(),
  size_id: z.string().max(64).nullable(),
  name: z.string().trim().min(1, "יש להזין שם").max(200),
  attributes: attrs,
  quantity: z.number().int().min(1, "כמות חייבת להיות חיובית").max(10_000_000),
  required_date: date,
  purchase_url: purchaseUrl,
  notes: z.string().trim().max(2000),
});

/** Manual row: from an existing catalog item (read only) or free text. */
export async function createManualPurchase(input: unknown, db: DB = getDb()) {
  const d = manualInput.parse(input);
  let image = null;
  if (d.component_id) {
    const comps = await loadComponents(db, { internal: true });
    const c = comps.get(d.component_id);
    if (!c) throw badRequest("רכיב לא קיים");
    if (c.sizes.length && !d.size_id) throw badRequest("יש לבחור מידה לרכיב זה");
    if (d.size_id && !c.sizes.some((s) => s.id === d.size_id)) throw badRequest("המידה אינה שייכת לרכיב");
    image = c.image;
  } else if (d.size_id) throw badRequest("מידה מהקטלוג רק לרכיב מהקטלוג");
  const [row] = await db
    .insert(purchaseItems)
    .values({ ...d, image, purchase_url: d.purchase_url || null, notes: d.notes || null })
    .returning();
  return row;
}

export const purchasePatch = z.object({
  name: z.string().trim().min(1).max(200),
  attributes: attrs,
  quantity: z.number().int().min(1).max(10_000_000),
  required_date: date,
  purchase_url: purchaseUrl,
  status: statusEnum,
  notes: z.string().trim().max(2000),
  needs_review: z.boolean(),
});

export async function updatePurchase(id: string, input: unknown, db: DB = getDb()) {
  const p = parsePatch(purchasePatch, input);
  const [row] = await db
    .update(purchaseItems)
    .set({
      ...p,
      ...(p.purchase_url !== undefined ? { purchase_url: p.purchase_url || null } : {}),
      ...(p.notes !== undefined ? { notes: p.notes || null } : {}),
      updated_at: new Date(),
    })
    .where(eq(purchaseItems.id, id))
    .returning();
  if (!row) throw notFound("שורת רכש לא נמצאה");
  return row;
}

export async function bulkPurchaseStatus(input: unknown, db: DB = getDb()) {
  const { ids, status } = z.object({ ids: z.array(z.uuid()).min(1).max(1000), status: statusEnum }).parse(input);
  const rows = await db
    .update(purchaseItems)
    .set({ status, updated_at: new Date() })
    .where(inArray(purchaseItems.id, ids))
    .returning({ id: purchaseItems.id });
  return { updated: rows.length };
}

/** Copy as a manual row (source details are not copied). */
export async function duplicatePurchase(id: string, db: DB = getDb()) {
  const [p] = await db.select().from(purchaseItems).where(eq(purchaseItems.id, id));
  if (!p) throw notFound("שורת רכש לא נמצאה");
  const [row] = await db
    .insert(purchaseItems)
    .values({
      component_id: p.component_id,
      size_id: p.size_id,
      name: p.name,
      attributes: p.attributes,
      image: p.image,
      quantity: p.quantity,
      required_date: p.required_date,
      purchase_url: p.purchase_url,
      notes: p.notes,
    })
    .returning();
  return row;
}

export const purchaseListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().max(100).optional(),
  from: date.optional(),
  to: date.optional(),
  type: z.string().max(100).optional(),
  order_id: z.uuid().optional(),
});

/** Default view shows rows still to buy (§8.8); ordered/received stay for history. */
export async function listPurchases(q: z.infer<typeof purchaseListQuery>, db: DB = getDb()) {
  const where: SQL[] = [];
  const statuses = (q.status ?? "to_buy").split(",").filter((s) => PURCHASE_STATUSES.some((x) => x.id === s)) as PurchaseStatus[];
  if (q.status !== "all" && statuses.length) where.push(inArray(purchaseItems.status, statuses));
  if (q.q) {
    const like = `%${q.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(or(ilike(purchaseItems.name, like), sql`${purchaseItems.attributes}::text ilike ${like}`, ilike(purchaseItems.notes, like))!);
  }
  if (q.from) where.push(sql`${purchaseItems.required_date} >= ${q.from}`);
  if (q.to) where.push(sql`${purchaseItems.required_date} <= ${q.to}`);
  if (q.type) where.push(sql`${purchaseItems.attributes}->>'סוג' = ${q.type}`);
  if (q.order_id) where.push(eq(purchaseItems.source_order_id, q.order_id));
  const rows = await db
    .select({ p: purchaseItems, order_number: orders.order_number, order_status: orders.status })
    .from(purchaseItems)
    .leftJoin(orders, eq(orders.id, purchaseItems.source_order_id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(asc(purchaseItems.required_date), asc(purchaseItems.created_at))
    .limit(2000);
  return rows.map((r) => ({ ...r.p, order_number: r.order_number, order_status: r.order_status }));
}

export type PurchaseRow = Awaited<ReturnType<typeof listPurchases>>[number];
export { getOrder };

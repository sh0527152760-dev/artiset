import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db";
import { componentTypes, kitTypes, orders, purchaseItems, readyKits, tags } from "@/db/schema";
import { orderFormSchema } from "@/lib/order-form";
import {
  ORDER_STATUSES,
  isLockedStatus,
  orderTotals,
  type OrderAttachment,
  type OrderCharge,
  type OrderComponent,
  type OrderHistoryEntry,
  type OrderItem,
  type OrderPersonalization,
  type OrderStatus,
} from "@/lib/orders";
import { priceOrder, type LineInput } from "@/lib/pricing/pricing";
import type { FieldValue, Selections } from "@/lib/types";
import { quoteInput, parsePatch } from "@/lib/validation";
import { badRequest, conflict, HttpError, notFound } from "@/server/http";
import { savePrivateFile } from "@/server/images";
import { getSetting, loadComponents } from "./catalog";

/* ───────────────────────── snapshot ───────────────────────── */

type LineReq = z.infer<typeof quoteInput>["lines"][number] & { id?: string };

/**
 * Price the lines from the database and build the full order snapshot (§7.1, §9):
 * component instance ids, names, images, chosen size id+label, general color names,
 * internal tassel base color, effective unit price and cost.
 */
export async function buildSnapshot(
  lines: LineReq[],
  shippingOptionId: string | null | undefined,
  opts: { admin?: boolean },
  db: DB = getDb(),
) {
  const ktIds = [...new Set(lines.map((l) => l.kit_type_id))];
  const rkIds = [...new Set(lines.map((l) => l.ready_kit_id).filter(Boolean) as string[])];
  const [kts, rks, comps, pricing, shippingSettings, types, colorTags] = await Promise.all([
    db.select().from(kitTypes).where(inArray(kitTypes.id, ktIds)),
    rkIds.length ? db.select().from(readyKits).where(inArray(readyKits.id, rkIds)) : Promise.resolve([]),
    loadComponents(db, { internal: true }),
    getSetting("pricing", db),
    getSetting("shipping", db),
    db.select({ id: componentTypes.id, name: componentTypes.name }).from(componentTypes),
    db.select({ id: tags.id, name: tags.name }).from(tags),
  ]);
  const typeName = new Map(types.map((t) => [t.id, t.name]));
  const tagName = new Map(colorTags.map((t) => [t.id, t.name]));

  const inputs: (LineInput & { rkName: string | null; rkImage: OrderItem["image"]; ktName: string; ktImage: OrderItem["image"] })[] =
    lines.map((l) => {
      const kt = kts.find((k) => k.id === l.kit_type_id && (opts.admin || k.is_active));
      if (!kt) throw badRequest("סוג ערכה לא זמין");
      const rk = l.ready_kit_id ? rks.find((r) => r.id === l.ready_kit_id && (opts.admin || r.is_active)) : null;
      if (l.ready_kit_id && (!rk || rk.kit_type_id !== kt.id)) throw badRequest("ערכה מוכנה לא זמינה");
      return {
        kitType: kt,
        selections: l.selections as Selections,
        quantity: l.quantity,
        readyKit: rk ? { id: rk.id, selections: rk.selections, special_price: rk.special_price } : null,
        rkName: rk?.name ?? null,
        rkImage: rk?.images[0] ?? null,
        ktName: kt.name,
        ktImage: kt.image ?? null,
      };
    });

  const shipping = shippingOptionId ? shippingSettings.options.find((o) => o.id === shippingOptionId) : null;
  if (shippingOptionId && !shipping) throw badRequest("אפשרות משלוח לא קיימת");
  const q = priceOrder(
    { lines: inputs, shipping_required: true, shipping_price: shipping ? shipping.price : null },
    comps,
    pricing,
    { internal: true },
  );

  const items: OrderItem[] = q.lines.map((ql, i) => {
    const inp = inputs[i];
    const fields = inp.kitType.fields;
    const components: OrderComponent[] = ql.components.map((pc) => {
      const c = comps.get(pc.component_id)!;
      const f = fields.find((x) => x.id === pc.field_id);
      const size = pc.size_id ? c.sizes.find((s) => s.id === pc.size_id) : null;
      const base = ql.resolve.base_colors.find((b) => b.field_id === pc.field_id);
      return {
        id: randomUUID(),
        field_id: pc.field_id,
        field_label: f?.label ?? "",
        component_id: c.id,
        type_id: c.type_id,
        name: c.name,
        type_name: typeName.get(c.type_id) ?? "",
        image: c.image ?? null,
        quantity_per_kit: pc.quantity_per_kit,
        unit_price: pc.unit_price,
        unit_cost: pc.unit_cost,
        size_id: pc.size_id,
        size_label: size?.label ?? null,
        color_names: c.color_tag_id ? [tagName.get(c.color_tag_id) ?? c.name] : null,
        base_color_id: base?.base_color_id ?? null,
        base_color_name: base?.base_color_id ? tagName.get(base.base_color_id) ?? null : null,
        base_needs_decision: !!base?.needs_admin_decision,
        attributes: size ? { "מידה": size.label } : null,
        text: c.text ?? null,
      };
    });
    const personalization: OrderPersonalization[] = [];
    for (const rf of ql.resolve.fields) {
      const v = rf.value as FieldValue | null;
      if (!rf.visible || !v) continue;
      const label = rf.field.label;
      if (v.kind === "text" && v.value.trim()) personalization.push({ field_id: rf.field.id, label, value: v.value.trim() });
      else if (v.kind === "choice") {
        const o = (rf.field.options ?? []).find((x) => x.id === v.option_id);
        if (o) personalization.push({ field_id: rf.field.id, label, value: o.label });
      } else if (v.kind === "file") personalization.push({ field_id: rf.field.id, label, value: "קובץ יישלח בהמשך" });
      else if (v.kind === "personalization" && v.mode !== "pool")
        personalization.push({
          field_id: rf.field.id,
          label,
          value: v.mode === "custom" ? (v.text ?? "").trim() : "קובץ יישלח בהמשך",
        });
    }
    return {
      id: lines[i].id && /^[0-9a-f-]{36}$/i.test(lines[i].id!) ? lines[i].id! : randomUUID(),
      kit_type_id: inp.kitType.id,
      ready_kit_id: inp.readyKit?.id ?? null,
      kit_name: inp.rkName ?? inp.ktName,
      kit_type_name: inp.ktName,
      image: inp.rkImage ?? inp.ktImage,
      quantity: ql.quantity,
      components,
      personalization,
      attachments: [],
      unit_price_before_discount: ql.unit_price_before_discount,
      discount_percent: ql.discount_percent,
      unit_price_after_discount: ql.unit_price_after_discount,
      extra_charges: ql.one_time_charges,
      line_total: ql.line_total,
      selections: ql.resolve.selections,
    };
  });
  return { quote: q, items, shipping };
}

/* ───────────────────────── website intake ───────────────────────── */

export const MAX_ORDER_FILES = 10;
export const MAX_ORDER_FILE_BYTES = 20 * 1024 * 1024;

/** Detect the real file type from its first bytes (§10: limits by actual type, not extension). */
export function sniffFileType(buf: Buffer): string | null {
  const head = buf.subarray(0, 16);
  const s = head.toString("latin1");
  if (s.startsWith("%PDF")) return "application/pdf";
  if (head[0] === 0x89 && s.slice(1, 4) === "PNG") return "image/png";
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (s.startsWith("GIF8")) return "image/gif";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp";
  if (s.slice(4, 8) === "ftyp" && /heic|heix|mif1|avif/.test(s.slice(8, 12))) return "image/heic";
  if (s.startsWith("%!PS")) return "application/postscript";
  if (s.startsWith("PK\u0003\u0004")) return "application/zip"; // docx / zip
  const text = buf.subarray(0, 2048).toString("utf8");
  if (/<svg[\s>]/i.test(text)) return "image/svg+xml";
  return null;
}

export const orderSubmission = z.object({
  source_request_id: z.uuid(),
  form: orderFormSchema,
  lines: z.array(quoteInput.shape.lines.element.extend({ id: z.uuid().optional() })).min(1).max(50),
  expected_total: z.number().int().min(0),
  files: z.array(z.object({ item_id: z.string().max(64).nullable() })).max(MAX_ORDER_FILES),
});
export type OrderSubmission = z.infer<typeof orderSubmission>;

function requestHash(p: OrderSubmission, files: { name: string; size: number }[]) {
  const canonical = JSON.stringify({
    form: p.form,
    lines: p.lines.map((l) => ({ ...l, selections: Object.fromEntries(Object.entries(l.selections).sort()) })),
    files: files.map((f, i) => ({ name: f.name, size: f.size, item_id: p.files[i]?.item_id ?? null })),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

async function nextOrderNumber(db: DB) {
  const { number_prefix } = await getSetting("orders", db);
  const r = await db.execute(sql`select nextval('order_number_seq')::int as n`);
  return `${number_prefix}${(r.rows[0] as { n: number }).n}`;
}

export type IntakeResult = {
  order_id: string;
  order_number: string;
  duplicate: boolean;
  summary: { items: { kit_name: string; quantity: number; line_total: number }[]; total: number; is_final: boolean; target_date: string };
};

function summaryOf(o: typeof orders.$inferSelect): IntakeResult["summary"] {
  return {
    items: o.items.map((l) => ({ kit_name: l.kit_name, quantity: l.quantity, line_total: l.line_total })),
    total: o.total,
    is_final: o.shipping_price !== null,
    target_date: o.target_date,
  };
}

/**
 * Atomic, idempotent intake of a website order (§9). The same source_request_id returns
 * the existing order; the same id with a different payload is rejected. The server
 * re-validates customer details, the build, availability and the price.
 */
export async function submitWebsiteOrder(
  payload: unknown,
  files: { name: string; type: string; buf: Buffer }[],
  db: DB = getDb(),
): Promise<IntakeResult> {
  const parsed = orderSubmission.safeParse(payload);
  if (!parsed.success) throw badRequest("פרטי ההזמנה אינם תקינים", parsed.error.issues);
  const p = parsed.data;
  if (files.length !== p.files.length) throw badRequest("פרטי הקבצים אינם תואמים");
  const hash = requestHash(p, files.map((f) => ({ name: f.name, size: f.buf.length })));

  const existing = await findByRequest(p.source_request_id, db);
  if (existing) return duplicateResult(existing, hash);

  // validate files before anything is stored
  let total = 0;
  for (const f of files) {
    total += f.buf.length;
    if (f.buf.length === 0) throw badRequest(`הקובץ ${f.name} ריק`);
    if (f.buf.length > MAX_ORDER_FILE_BYTES) throw badRequest(`הקובץ ${f.name} גדול מ-20MB`);
    if (!sniffFileType(f.buf)) throw badRequest(`סוג הקובץ ${f.name} אינו נתמך`);
  }
  if (total > 60 * 1024 * 1024) throw badRequest("סך הקבצים גדול מדי");

  const shippingOptions = (await getSetting("shipping", db)).options;
  if (shippingOptions.length && !p.form.shipping_option_id) throw badRequest("יש לבחור משלוח או איסוף");
  const { quote, items, shipping } = await buildSnapshot(p.lines, p.form.shipping_option_id || null, {}, db);
  if (!quote.valid) {
    throw new HttpError(400, "יש בהרכבה פריט שאינו זמין או שדה חסר. חזרו לעריכה", {
      code: "invalid_build",
      lines: quote.lines.map((l) => l.errors),
    });
  }
  if (quote.lines.some((l) => l.resolve.cleared.length > 0))
    throw conflict("חלק מהבחירות אינן זמינות עוד. חזרו לעריכה ובדקו את ההרכבה", { code: "build_changed" });
  if (quote.total !== p.expected_total)
    throw conflict("המחיר עודכן מאז שהוצג. בדקו את הסכום החדש ואשרו שוב", {
      code: "price_changed",
      total: quote.total,
    });
  if (shipping?.requires_address && (!p.form.address.city || !p.form.address.street))
    throw badRequest("יש להזין כתובת למשלוח");

  const now = new Date().toISOString();
  const attachments: OrderAttachment[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const ref = await savePrivateFile(f.buf, f.name, sniffFileType(f.buf)!, "orders");
    const clientItem = p.files[i].item_id;
    const lineIdx = clientItem ? p.lines.findIndex((l) => (l as LineReq).id === clientItem) : -1;
    attachments.push({
      ...ref,
      id: randomUUID(),
      item_id: lineIdx >= 0 ? items[lineIdx].id : null,
      uploaded_at: now,
      uploaded_by: "customer",
      approval: null,
    });
  }
  for (const a of attachments) if (a.item_id) items.find((l) => l.id === a.item_id)!.attachments.push(a.id);

  const f = p.form;
  try {
    const [row] = await db.transaction(async (tx) => {
      const order_number = await nextOrderNumber(tx as unknown as DB);
      return tx
        .insert(orders)
        .values({
          order_number,
          source: "website",
          source_request_id: p.source_request_id,
          source_request_hash: hash,
          customer_name: f.customer_name,
          email: f.email.toLowerCase(),
          phone: f.phone,
          organization: f.organization,
          address: shipping?.requires_address ? f.address : null,
          delivery_method: shipping
            ? { option_id: shipping.id, label: shipping.label, requires_address: shipping.requires_address }
            : { option_id: null, label: "ייקבע בהמשך", requires_address: false },
          target_date: f.target_date,
          event_date: f.event_date || null,
          items,
          subtotal: quote.subtotal,
          discount: quote.discount,
          shipping_price: quote.shipping_price,
          extra_charges: [],
          total: quote.total,
          customer_notes: f.notes || null,
          attachments,
          status: "new",
          status_history: [{ at: now, kind: "created", to: "new", note: "התקבלה מהאתר" }],
        })
        .returning();
    });
    return { order_id: row.id, order_number: row.order_number, duplicate: false, summary: summaryOf(row) };
  } catch (e) {
    // concurrent retry with the same request id: the unique index decides
    const again = await findByRequest(p.source_request_id, db);
    if (again) return duplicateResult(again, hash);
    throw e;
  }
}

async function findByRequest(id: string, db: DB) {
  const [o] = await db.select().from(orders).where(eq(orders.source_request_id, id));
  return o ?? null;
}

function duplicateResult(o: typeof orders.$inferSelect, hash: string): IntakeResult {
  if (o.source_request_hash !== hash)
    throw conflict("בקשה זו כבר התקבלה עם פרטים אחרים. רעננו את הדף ושלחו בקשה חדשה", { code: "request_mismatch" });
  return { order_id: o.id, order_number: o.order_number, duplicate: true, summary: summaryOf(o) };
}

/* ───────────────────────── admin: manual orders ───────────────────────── */

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך לא תקין");
const money = z.number().int().min(0).max(1_000_000_000);
const charge = z.object({ label: z.string().trim().min(1).max(120), amount: z.number().int().min(-1_000_000_000).max(1_000_000_000) });

const customerShape = {
  customer_name: z.string().trim().min(1, "יש להזין שם").max(120),
  email: z.union([z.literal(""), z.email().max(200)]),
  phone: z.string().trim().max(40),
  organization: z.string().trim().max(200),
  address: z.object({ city: z.string().trim().max(100), street: z.string().trim().max(200), notes: z.string().trim().max(300) }).nullable(),
  delivery_method: z.object({ option_id: z.string().max(64).nullable(), label: z.string().trim().max(120), requires_address: z.boolean() }),
  target_date: date,
  event_date: date.nullable(),
  confirmed_delivery_date: date.nullable(),
  customer_notes: z.string().trim().max(3000).nullable(),
  admin_notes: z.string().trim().max(10000).nullable(),
};

export const manualOrderInput = z.object({
  ...customerShape,
  lines: quoteInput.shape.lines,
  shipping_price: money.nullable(),
});

export async function createManualOrder(input: unknown, db: DB = getDb()) {
  const d = manualOrderInput.parse(input);
  const { quote, items } = await buildSnapshot(d.lines, null, { admin: true }, db);
  const errs = quote.lines.flatMap((l) => l.errors.filter((e) => e.code !== "below_min_quantity"));
  if (errs.length) throw badRequest(errs[0].message, errs);
  const t = orderTotals({ items, extra_charges: [], shipping_price: d.shipping_price });
  const now = new Date().toISOString();
  const [row] = await db.transaction(async (tx) => {
    const order_number = await nextOrderNumber(tx as unknown as DB);
    return tx
      .insert(orders)
      .values({
        ...d,
        email: d.email.toLowerCase(),
        order_number,
        source: "manual",
        items: t.items,
        subtotal: t.subtotal,
        discount: t.discount,
        total: t.total,
        status: "new",
        status_history: [{ at: now, kind: "created", to: "new", note: "הזמנה ידנית" }],
      })
      .returning();
  });
  return row;
}

/** Copy an order as a new manual order (new number, status "new", no attachments or payments). */
export async function duplicateOrder(id: string, db: DB = getDb()) {
  const o = await getOrder(id, db);
  const now = new Date().toISOString();
  const items = o.items.map((l) => ({
    ...l,
    id: randomUUID(),
    attachments: [],
    components: l.components.map((c) => ({ ...c, id: randomUUID() })),
  }));
  const [row] = await db.transaction(async (tx) => {
    const order_number = await nextOrderNumber(tx as unknown as DB);
    return tx
      .insert(orders)
      .values({
        order_number,
        source: "manual",
        customer_name: o.customer_name,
        email: o.email,
        phone: o.phone,
        organization: o.organization,
        address: o.address,
        delivery_method: o.delivery_method,
        target_date: o.target_date,
        event_date: o.event_date,
        items,
        subtotal: o.subtotal,
        discount: o.discount,
        shipping_price: o.shipping_price,
        extra_charges: o.extra_charges,
        total: o.total,
        customer_notes: o.customer_notes,
        status: "new",
        status_history: [{ at: now, kind: "created", to: "new", note: `שוכפלה מהזמנה ${o.order_number}` }],
      })
      .returning();
  });
  return row;
}

/* ───────────────────────── admin: read ───────────────────────── */

export async function getOrder(id: string, db: DB = getDb()) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("הזמנה לא נמצאה");
  const [o] = await db.select().from(orders).where(eq(orders.id, id));
  if (!o) throw notFound("הזמנה לא נמצאה");
  return o;
}

export const orderListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().max(200).optional(), // comma separated
  from: date.optional(),
  to: date.optional(),
  sort: z.enum(["target", "created"]).optional(),
  email: z.string().max(200).optional(),
});

export async function listOrders(query: z.infer<typeof orderListQuery>, db: DB = getDb()) {
  const where: SQL[] = [];
  if (query.q) {
    const like = `%${query.q.replace(/[%_]/g, "\\$&")}%`;
    where.push(
      or(
        ilike(orders.order_number, like),
        ilike(orders.customer_name, like),
        ilike(orders.organization, like),
        ilike(orders.email, like),
        ilike(orders.phone, like),
      )!,
    );
  }
  if (query.status) {
    const st = query.status.split(",").filter((s) => ORDER_STATUSES.some((x) => x.id === s)) as OrderStatus[];
    if (st.length) where.push(inArray(orders.status, st));
  }
  if (query.from) where.push(sql`${orders.target_date} >= ${query.from}`);
  if (query.to) where.push(sql`${orders.target_date} <= ${query.to}`);
  if (query.email) where.push(eq(sql`lower(${orders.email})`, query.email.toLowerCase()));
  const rows = await db
    .select()
    .from(orders)
    .where(where.length ? and(...where) : undefined)
    .orderBy(query.sort === "created" ? desc(orders.created_at) : asc(orders.target_date), desc(orders.created_at))
    .limit(500);
  return rows.map(listRow);
}

export function listRow(o: typeof orders.$inferSelect) {
  return {
    id: o.id,
    order_number: o.order_number,
    source: o.source,
    customer_name: o.customer_name,
    organization: o.organization,
    email: o.email,
    phone: o.phone,
    created_at: o.created_at,
    target_date: o.target_date,
    confirmed_delivery_date: o.confirmed_delivery_date,
    kits: o.items.reduce((s, l) => s + l.quantity, 0),
    total: o.total,
    is_final: o.shipping_price !== null,
    status: o.status,
  };
}

/** §8.5 customers are derived from orders (grouped by email; never merged by organization name). */
export async function listCustomers(q: string | undefined, db: DB = getDb()) {
  const rows = await listOrders({ q, sort: "created" }, db);
  const map = new Map<string, { key: string; customer_name: string; organization: string; email: string; phone: string; orders: number; total: number; last_order_at: Date; last_order_id: string }>();
  for (const o of rows) {
    const key = o.email || `${o.customer_name}|${o.phone}`;
    const c = map.get(key);
    if (!c) {
      map.set(key, {
        key,
        customer_name: o.customer_name,
        organization: o.organization,
        email: o.email,
        phone: o.phone,
        orders: 1,
        total: o.status === "canceled" ? 0 : o.total,
        last_order_at: o.created_at,
        last_order_id: o.id,
      });
    } else {
      c.orders += 1;
      if (o.status !== "canceled") c.total += o.total;
    }
  }
  return [...map.values()];
}

/* ───────────────────────── admin: updates ───────────────────────── */

export const orderPatch = z.object({
  ...customerShape,
  shipping_price: money.nullable(),
  extra_charges: z.array(charge).max(30),
  items: z
    .array(
      z.object({
        id: z.string(),
        quantity: z.number().int().min(1).max(100000).optional(),
        unit_price_after_discount: money.optional(),
        extra_charges: z.array(charge).max(30).optional(),
        /** admin decision of a tassel base color, keyed by component instance id */
        base_colors: z.record(z.string(), z.uuid().nullable()).optional(),
      }),
    )
    .max(50),
  /** required when changing an order that is already approved (§8.3) */
  change_note: z.string().trim().max(1000),
});

const MATERIAL_KEYS = ["items", "extra_charges", "shipping_price", "target_date", "confirmed_delivery_date", "delivery_method", "address"];

export async function updateOrder(id: string, input: unknown, db: DB = getDb()) {
  const o = await getOrder(id, db);
  const patch = parsePatch(orderPatch, input);
  const material = Object.keys(patch).some((k) => MATERIAL_KEYS.includes(k));
  if (material && isLockedStatus(o.status) && !patch.change_note)
    throw badRequest("ההזמנה כבר מאושרת: יש לתעד את סיבת השינוי");
  if (o.status === "canceled" && material) throw badRequest("לא ניתן לשנות הזמנה מבוטלת");

  let items = o.items;
  let itemsChanged = false;
  if (patch.items) {
    const tagRows = await db.select({ id: tags.id, name: tags.name }).from(tags);
    const tagName = new Map(tagRows.map((t) => [t.id, t.name]));
    items = o.items.map((l) => {
      const p = patch.items!.find((x) => x.id === l.id);
      if (!p) return l;
      const next = { ...l };
      if (p.quantity !== undefined && p.quantity !== l.quantity) {
        next.quantity = p.quantity;
        itemsChanged = true;
      }
      if (p.unit_price_after_discount !== undefined) next.unit_price_after_discount = p.unit_price_after_discount;
      if (p.extra_charges) next.extra_charges = p.extra_charges;
      if (p.base_colors) {
        next.components = l.components.map((c) => {
          if (!(c.id in p.base_colors!)) return c;
          const bid = p.base_colors![c.id];
          if (bid && !tagName.has(bid)) throw badRequest("צבע בסיס לא קיים");
          itemsChanged = true;
          return { ...c, base_color_id: bid, base_color_name: bid ? tagName.get(bid)! : null };
        });
      }
      return next;
    });
  }
  const shipping_price = patch.shipping_price !== undefined ? patch.shipping_price : o.shipping_price;
  const extra_charges = patch.extra_charges ?? o.extra_charges;
  const t = orderTotals({ items, extra_charges, shipping_price });

  const history: OrderHistoryEntry[] = [...o.status_history];
  if (material || patch.change_note)
    history.push({ at: new Date().toISOString(), kind: "edit", note: patch.change_note || "עדכון פרטים" });

  const { change_note: _n, items: _i, ...rest } = patch;
  void _n;
  void _i;
  const [row] = await db
    .update(orders)
    .set({
      ...rest,
      ...(rest.email !== undefined ? { email: rest.email.toLowerCase() } : {}),
      items: t.items,
      subtotal: t.subtotal,
      discount: t.discount,
      total: t.total,
      shipping_price,
      extra_charges,
      status_history: history,
      updated_at: new Date(),
    })
    .where(eq(orders.id, id))
    .returning();
  if (itemsChanged) await flagPurchaseReview(id, db);
  return row;
}

/** A change or cancel of the source order never overwrites purchasing — it flags it for review (§7.4). */
async function flagPurchaseReview(orderId: string, db: DB) {
  await db.update(purchaseItems).set({ needs_review: true, updated_at: new Date() }).where(eq(purchaseItems.source_order_id, orderId));
}

export const statusInput = z.object({
  status: z.enum(ORDER_STATUSES.map((s) => s.id) as [OrderStatus, ...OrderStatus[]]),
  note: z.string().trim().max(1000).optional(),
});

export async function setOrderStatus(id: string, input: unknown, db: DB = getDb()) {
  const { status, note } = statusInput.parse(input);
  const o = await getOrder(id, db);
  if (o.status === status) return o;
  const entry: OrderHistoryEntry = { at: new Date().toISOString(), kind: "status", from: o.status, to: status, ...(note ? { note } : {}) };
  const [row] = await db
    .update(orders)
    .set({ status, status_history: [...o.status_history, entry], updated_at: new Date() })
    .where(eq(orders.id, id))
    .returning();
  if (status === "canceled") await flagPurchaseReview(id, db);
  return row;
}

export async function addOrderNote(id: string, note: string, db: DB = getDb()) {
  const n = z.string().trim().min(1).max(2000).parse(note);
  const o = await getOrder(id, db);
  const [row] = await db
    .update(orders)
    .set({ status_history: [...o.status_history, { at: new Date().toISOString(), kind: "note", note: n }], updated_at: new Date() })
    .where(eq(orders.id, id))
    .returning();
  return row;
}

/* ───────────────────────── attachments ───────────────────────── */

export async function addAdminAttachment(id: string, file: { name: string; buf: Buffer }, itemId: string | null, db: DB = getDb()) {
  const o = await getOrder(id, db);
  if (file.buf.length > MAX_ORDER_FILE_BYTES * 2.5) throw badRequest("הקובץ גדול מ-50MB");
  if (itemId && !o.items.some((l) => l.id === itemId)) throw badRequest("שורת ערכה לא קיימת");
  const ref = await savePrivateFile(file.buf, file.name, sniffFileType(file.buf) ?? "application/octet-stream", "orders");
  const att: OrderAttachment = {
    ...ref,
    id: randomUUID(),
    item_id: itemId,
    uploaded_at: new Date().toISOString(),
    uploaded_by: "admin",
    approval: null,
  };
  const items = itemId ? o.items.map((l) => (l.id === itemId ? { ...l, attachments: [...l.attachments, att.id] } : l)) : o.items;
  const [row] = await db
    .update(orders)
    .set({ attachments: [...o.attachments, att], items, updated_at: new Date() })
    .where(eq(orders.id, id))
    .returning();
  return row;
}

export async function setAttachmentApproval(id: string, attId: string, approval: unknown, db: DB = getDb()) {
  const a = z.enum(["pending", "approved", "rejected"]).nullable().parse(approval);
  const o = await getOrder(id, db);
  if (!o.attachments.some((x) => x.id === attId)) throw notFound("קובץ לא נמצא");
  const [row] = await db
    .update(orders)
    .set({
      attachments: o.attachments.map((x) => (x.id === attId ? { ...x, approval: a } : x)),
      updated_at: new Date(),
    })
    .where(eq(orders.id, id))
    .returning();
  return row;
}

/** Private keys referenced by any order (order files must never be cleaned up). */
export function orderFileKeys(o: { attachments: OrderAttachment[] }) {
  return o.attachments.map((a) => a.key);
}

export type OrderRow = typeof orders.$inferSelect;
export type { OrderCharge };

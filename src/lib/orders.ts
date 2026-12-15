/**
 * Business-app domain (SPEC §7–§8): order snapshot types and pure helpers shared by
 * server and admin UI. All amounts are integer agorot.
 */
import type { ImageRef, FileRef, Selections } from "@/lib/types";

export const ORDER_STATUSES = [
  { id: "new", label: "חדשה" },
  { id: "in_progress", label: "בטיפול" },
  { id: "approved", label: "מאושרת" },
  { id: "preparing", label: "בהכנה" },
  { id: "ready", label: "מוכנה" },
  { id: "delivered", label: "סופקה" },
  { id: "canceled", label: "מבוטלת" },
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number]["id"];
export const statusLabel = (s: string) => ORDER_STATUSES.find((x) => x.id === s)?.label ?? s;
/** From "approved" on, a material change needs an explicit, documented reason (§8.3). */
export const isLockedStatus = (s: OrderStatus) => ["approved", "preparing", "ready", "delivered"].includes(s);

export const PURCHASE_STATUSES = [
  { id: "to_buy", label: "לרכישה" },
  { id: "ordered", label: "הוזמן" },
  { id: "received", label: "התקבל" },
  { id: "canceled", label: "בוטל" },
] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number]["id"];
export const purchaseStatusLabel = (s: string) => PURCHASE_STATUSES.find((x) => x.id === s)?.label ?? s;

export type OrderCharge = { label: string; amount: number };
export type OrderAddress = { city: string; street: string; notes: string };
export type DeliveryMethod = { option_id: string | null; label: string; requires_address: boolean };

/** One component instance in an order line (§7.1). base_color_* are internal only. */
export type OrderComponent = {
  id: string; // stable instance id within the line
  field_id: string;
  field_label: string;
  component_id: string | null;
  type_id: string | null;
  name: string;
  type_name: string;
  image: ImageRef | null;
  quantity_per_kit: number;
  unit_price: number;
  unit_cost: number | null;
  size_id: string | null;
  size_label: string | null;
  color_names: string[] | null;
  base_color_id: string | null;
  base_color_name: string | null;
  /** tassel whose base could not be derived: the admin must decide before purchasing */
  base_needs_decision: boolean;
  attributes: Record<string, string> | null;
  text: string | null;
};

/** Non-component choices (text, option, file-later, custom personalization). */
export type OrderPersonalization = { field_id: string; label: string; value: string };

export type OrderItem = {
  id: string;
  kit_type_id: string | null;
  ready_kit_id: string | null;
  kit_name: string;
  kit_type_name: string;
  image: ImageRef | null;
  quantity: number;
  components: OrderComponent[];
  personalization: OrderPersonalization[];
  attachments: string[]; // attachment ids linked to this line
  unit_price_before_discount: number;
  discount_percent: number;
  unit_price_after_discount: number;
  extra_charges: OrderCharge[];
  line_total: number;
  /** the builder selections at order time, kept for duplication / traceability */
  selections: Selections | null;
};

export type OrderAttachment = FileRef & {
  id: string;
  item_id: string | null;
  uploaded_at: string;
  uploaded_by: "customer" | "admin";
  approval: "pending" | "approved" | "rejected" | null;
};

export type OrderHistoryEntry = {
  at: string;
  kind: "created" | "status" | "edit" | "note";
  from?: string;
  to?: string;
  note?: string;
};

export type PurchaseAttributes = Record<string, string>;

/* ───────────────────────── totals ───────────────────────── */

export const lineTotal = (l: Pick<OrderItem, "unit_price_after_discount" | "quantity" | "extra_charges">) =>
  l.unit_price_after_discount * l.quantity + l.extra_charges.reduce((s, c) => s + c.amount, 0);

/** Recompute order totals from the stored snapshot (used after admin edits). */
export function orderTotals(o: { items: OrderItem[]; extra_charges: OrderCharge[]; shipping_price: number | null }) {
  const items = o.items.map((l) => ({ ...l, line_total: lineTotal(l) }));
  const subtotal = items.reduce((s, l) => s + l.line_total, 0);
  const discount = items.reduce((s, l) => s + (l.unit_price_before_discount - l.unit_price_after_discount) * l.quantity, 0);
  const total = subtotal + o.extra_charges.reduce((s, c) => s + c.amount, 0) + (o.shipping_price ?? 0);
  return { items, subtotal, discount, total };
}

export const totalKits = (items: Pick<OrderItem, "quantity">[]) => items.reduce((s, l) => s + l.quantity, 0);

/* ───────────────────────── prep list (§8.4) ───────────────────────── */

export type PrepRow = {
  key: string;
  name: string;
  type_name: string;
  image: ImageRef | null;
  size_label: string | null;
  color_names: string[] | null;
  base_color_name: string | null;
  base_needs_decision: boolean;
  text: string | null;
  quantity: number;
  uses: { item_id: string; kit_name: string; quantity: number }[];
};

/** Identity of a physical component for prep and purchasing: same item, size, colors, base, model and print. */
export function componentKey(c: Pick<OrderComponent, "component_id" | "name" | "size_id" | "size_label" | "color_names" | "base_color_id" | "attributes" | "text">) {
  return JSON.stringify([
    c.component_id ?? `name:${c.name}`,
    c.size_id ?? c.size_label ?? null,
    [...(c.color_names ?? [])].sort(),
    c.base_color_id ?? null,
    c.attributes ? Object.entries(c.attributes).sort() : null,
    c.text ?? null,
  ]);
}

/** Total quantity of each component = quantity per kit × kits, merged across lines (§8.4). */
export function prepList(items: OrderItem[]): PrepRow[] {
  const rows = new Map<string, PrepRow>();
  for (const l of items) {
    for (const c of l.components) {
      const key = componentKey(c);
      const q = c.quantity_per_kit * l.quantity;
      let r = rows.get(key);
      if (!r) {
        r = {
          key,
          name: c.name,
          type_name: c.type_name,
          image: c.image,
          size_label: c.size_label,
          color_names: c.color_names,
          base_color_name: c.base_color_name,
          base_needs_decision: c.base_needs_decision && !c.base_color_id,
          text: c.text,
          quantity: 0,
          uses: [],
        };
        rows.set(key, r);
      }
      r.quantity += q;
      r.uses.push({ item_id: l.id, kit_name: l.kit_name, quantity: q });
    }
  }
  return [...rows.values()].sort((a, b) => a.type_name.localeCompare(b.type_name, "he") || a.name.localeCompare(b.name, "he"));
}

/* ───────────────────────── purchasing (§7.4, §8.8) ───────────────────────── */

export function purchaseAttributesOf(c: OrderComponent): PurchaseAttributes {
  const a: PurchaseAttributes = { ...(c.attributes ?? {}) };
  if (c.type_name) a["סוג"] = c.type_name;
  if (c.size_label) a["מידה"] = c.size_label;
  if (c.color_names?.length) a["צבע"] = c.color_names.join(", ");
  if (c.base_color_name) a["צבע בסיס"] = c.base_color_name;
  if (c.text) a["טקסט"] = c.text;
  return a;
}

export type PurchaseCandidate = {
  source_item_id: string;
  source_component_id: string;
  kit_name: string;
  component_id: string | null;
  size_id: string | null;
  name: string;
  image: ImageRef | null;
  attributes: PurchaseAttributes;
  required_quantity: number;
  /** tassel without a base color: cannot be imported until the admin sets it */
  blocked_reason: string | null;
};

export function purchaseCandidates(items: OrderItem[]): PurchaseCandidate[] {
  return items.flatMap((l) =>
    l.components.map((c) => ({
      source_item_id: l.id,
      source_component_id: c.id,
      kit_name: l.kit_name,
      component_id: c.component_id,
      size_id: c.size_id,
      name: c.name,
      image: c.image,
      attributes: purchaseAttributesOf(c),
      required_quantity: c.quantity_per_kit * l.quantity,
      blocked_reason: c.base_needs_decision && !c.base_color_id ? "יש לקבוע צבע בסיס לגדיל לפני רכש" : null,
    })),
  );
}

type PurchaseLike = {
  id: string;
  component_id: string | null;
  size_id: string | null;
  name: string;
  attributes: PurchaseAttributes;
  status: string;
  quantity: number;
  required_date: string;
};

/**
 * Optional consolidated view: sums identical items (same component or same identified
 * name, same current attributes incl. size and base color, same status). Never merges
 * records; unidentified manual rows stay separate.
 */
export function consolidate<T extends PurchaseLike>(rows: T[]) {
  const groups = new Map<string, { key: string; name: string; attributes: PurchaseAttributes; status: string; quantity: number; earliest: string; rows: T[] }>();
  for (const r of rows) {
    const identity = r.component_id ?? `manual:${r.id}`;
    const key = JSON.stringify([identity, r.size_id, Object.entries(r.attributes).sort(), r.status]);
    let g = groups.get(key);
    if (!g) {
      g = { key, name: r.name, attributes: r.attributes, status: r.status, quantity: 0, earliest: r.required_date, rows: [] };
      groups.set(key, g);
    }
    g.quantity += r.quantity;
    if (r.required_date < g.earliest) g.earliest = r.required_date;
    g.rows.push(r);
  }
  return [...groups.values()].sort((a, b) => a.earliest.localeCompare(b.earliest));
}

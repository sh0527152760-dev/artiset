/**
 * Central pricing service (§4). One pure function family used by the catalog,
 * kit page, builder, quote, order intake and admin. All amounts are integer agorot.
 * The server always recomputes; prices coming from the browser are never trusted.
 */
import type { Selections } from "@/lib/types";
import {
  combinationKey,
  resolveKit,
  type ResolveResult,
  type ResolverComponent,
  type ResolverKitType,
} from "@/lib/builder/resolve";

export type DiscountTier = { min_quantity: number; discount_percent: number };

export type PricingSettings = {
  discount_tiers: DiscountTier[];
  /** "line": tier by each kit line's quantity (default). "order": by total kits in the order. */
  discount_scope: "line" | "order";
  /** Default false: a quantity discount does not stack with a special price. */
  special_price_stacks_with_discount: boolean;
};

export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  discount_tiers: [],
  discount_scope: "line",
  special_price_stacks_with_discount: false,
};

export type Charge = { label: string; amount: number };

export type ReadyKitRef = { id: string; selections: Selections; special_price: number | null };

export type LineInput = {
  kitType: ResolverKitType & { name?: string };
  selections: Selections;
  quantity: number;
  readyKit?: ReadyKitRef | null;
  /** extra one-time charges for this line set by the admin (not discounted) */
  extra_charges?: Charge[];
};

export type PricedComponent = {
  field_id: string;
  component_id: string;
  size_id: string | null;
  quantity_per_kit: number;
  unit_price: number; // effective price (size price replaces component price)
  unit_cost: number | null;
};

export type LineQuote = {
  resolve: ResolveResult;
  quantity: number;
  min_quantity: number;
  components: PricedComponent[];
  /** base + components + choices (the part a special price replaces) */
  unit_base: number;
  /** per-unit personalization / text / file add-ons */
  unit_addons: number;
  special_price_applied: boolean;
  unit_price_before_discount: number;
  discount_percent: number;
  unit_price_after_discount: number;
  one_time_charges: Charge[];
  line_total: number;
  errors: { field_id?: string; code: string; message: string }[];
};

export type OrderQuote = {
  lines: LineQuote[];
  subtotal: number; // sum of line totals
  discount: number; // total discount amount (before vs after) across lines
  order_charges: Charge[];
  shipping_price: number | null;
  /** total is final only when shipping is known (or not needed) */
  total: number;
  is_final: boolean;
  total_kits: number;
  valid: boolean;
};

export const isPositiveInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;

/** Highest tier whose threshold does not exceed the quantity. */
export function discountFor(tiers: DiscountTier[], quantity: number): number {
  let best: DiscountTier | null = null;
  for (const t of tiers) {
    if (t.min_quantity <= quantity && (!best || t.min_quantity > best.min_quantity)) best = t;
  }
  return best ? best.discount_percent : 0;
}

/** Round to the agora, half up. Percent may have up to 2 decimals. */
export function applyPercent(amount: number, percent: number): number {
  const bp = Math.round(percent * 100); // basis points
  return Math.floor((amount * (10000 - bp) + 5000) / 10000);
}

/** Effective price of a component, honoring the chosen size (null size price = component price). */
export function effectivePrice(c: ResolverComponent, sizeId: string | null | undefined): number {
  if (sizeId) {
    const s = c.sizes.find((x) => x.id === sizeId);
    if (s && s.price !== null && s.price !== undefined) return s.price;
  }
  return c.price;
}

export function effectiveCost(c: ResolverComponent, sizeId: string | null | undefined): number | null {
  if (sizeId) {
    const s = c.sizes.find((x) => x.id === sizeId);
    if (s && s.cost !== null && s.cost !== undefined) return s.cost;
  }
  return c.cost ?? null;
}

function toMap(components: Map<string, ResolverComponent> | Record<string, ResolverComponent>) {
  return components instanceof Map ? components : new Map(Object.entries(components));
}

/** Price one kit line. `orderKits` is used when the discount scope is "order". */
export function priceLine(
  line: LineInput,
  components: Map<string, ResolverComponent> | Record<string, ResolverComponent>,
  settings: PricingSettings,
  opts: { internal?: boolean; orderKits?: number } = {},
): LineQuote {
  const comps = toMap(components);
  const kt = line.kitType;
  const resolve = resolveKit({ kitType: kt, components: comps, selections: line.selections, internal: opts.internal });
  const errors: LineQuote["errors"] = [...resolve.errors];

  if (!isPositiveInt(line.quantity)) errors.push({ code: "invalid_quantity", message: "כמות חייבת להיות מספר שלם חיובי" });
  else if (line.quantity < kt.min_quantity)
    errors.push({ code: "below_min_quantity", message: `כמות מינימלית להזמנה: ${kt.min_quantity}` });

  let unit_base = kt.base_price;
  let unit_addons = 0;
  const one_time_charges: Charge[] = [];
  const priced: PricedComponent[] = [];

  for (const rf of resolve.fields) {
    const f = rf.field;
    const v = rf.value;
    if (!rf.visible || !v) continue;
    const qty = f.quantity > 0 ? f.quantity : 1;

    if (f.input_type === "component" && v.kind === "component") {
      const c = comps.get(v.component_id)!;
      const unit = effectivePrice(c, v.size_id);
      unit_base += unit * qty;
      priced.push({
        field_id: f.id,
        component_id: c.id,
        size_id: v.size_id ?? null,
        quantity_per_kit: qty,
        unit_price: unit,
        unit_cost: effectiveCost(c, v.size_id),
      });
    } else if (f.input_type === "choice" && v.kind === "choice") {
      const o = (f.options ?? []).find((x) => x.id === v.option_id);
      unit_base += (o?.price ?? 0) * qty;
    } else if (f.input_type === "personalization" && v.kind === "personalization" && v.mode === "pool" && v.component_id) {
      const c = comps.get(v.component_id)!;
      unit_addons += c.price * qty;
      priced.push({
        field_id: f.id,
        component_id: c.id,
        size_id: null,
        quantity_per_kit: qty,
        unit_price: c.price,
        unit_cost: c.cost ?? null,
      });
    }
    // field-level add-ons apply whenever the field has a value
    if (f.pricing?.per_unit) unit_addons += f.pricing.per_unit;
    if (f.pricing?.one_time) one_time_charges.push({ label: f.label, amount: f.pricing.one_time });
  }

  // Special price replaces the basic unit price only for the original combination.
  const rk = line.readyKit;
  const special_price_applied =
    !!rk &&
    rk.special_price !== null &&
    rk.special_price !== undefined &&
    combinationKey(kt, resolve.selections) === combinationKey(kt, rk.selections);
  if (special_price_applied) unit_base = rk!.special_price!;

  const unit_price_before_discount = unit_base + unit_addons;
  const tierQty = settings.discount_scope === "order" ? opts.orderKits ?? line.quantity : line.quantity;
  let discount_percent = isPositiveInt(line.quantity) ? discountFor(settings.discount_tiers, tierQty) : 0;
  if (special_price_applied && !settings.special_price_stacks_with_discount) discount_percent = 0;

  const unit_price_after_discount = applyPercent(unit_price_before_discount, discount_percent);
  for (const ch of line.extra_charges ?? []) one_time_charges.push(ch);
  const qty = isPositiveInt(line.quantity) ? line.quantity : 0;
  const line_total = unit_price_after_discount * qty + one_time_charges.reduce((s, c) => s + c.amount, 0);

  return {
    resolve,
    quantity: qty,
    min_quantity: kt.min_quantity,
    components: priced,
    unit_base,
    unit_addons,
    special_price_applied,
    unit_price_before_discount,
    discount_percent,
    unit_price_after_discount,
    one_time_charges,
    line_total,
    errors,
  };
}

/** Price a whole order / quote. shipping: null = not yet known (total is not final). */
export function priceOrder(
  input: { lines: LineInput[]; order_charges?: Charge[]; shipping_price?: number | null; shipping_required?: boolean },
  components: Map<string, ResolverComponent> | Record<string, ResolverComponent>,
  settings: PricingSettings,
  opts: { internal?: boolean } = {},
): OrderQuote {
  const total_kits = input.lines.reduce((s, l) => s + (isPositiveInt(l.quantity) ? l.quantity : 0), 0);
  const lines = input.lines.map((l) => priceLine(l, components, settings, { ...opts, orderKits: total_kits }));
  const subtotal = lines.reduce((s, l) => s + l.line_total, 0);
  const discount = lines.reduce(
    (s, l) => s + (l.unit_price_before_discount - l.unit_price_after_discount) * l.quantity,
    0,
  );
  const order_charges = input.order_charges ?? [];
  const shipping_required = input.shipping_required ?? false;
  const shipping_price = input.shipping_price ?? null;
  const known_shipping = shipping_price ?? 0;
  const total = subtotal + order_charges.reduce((s, c) => s + c.amount, 0) + known_shipping;
  const is_final = !shipping_required || shipping_price !== null;
  return {
    lines,
    subtotal,
    discount,
    order_charges,
    shipping_price,
    total,
    is_final,
    total_kits,
    valid: lines.length > 0 && lines.every((l) => l.errors.length === 0),
  };
}

/** Validate discount tiers: positive integer thresholds, 0–100 percent, no duplicate thresholds. */
export function validateTiers(tiers: DiscountTier[]): string | null {
  const seen = new Set<number>();
  for (const t of tiers) {
    if (!isPositiveInt(t.min_quantity)) return "סף כמות חייב להיות מספר שלם חיובי";
    if (typeof t.discount_percent !== "number" || t.discount_percent < 0 || t.discount_percent > 100)
      return "אחוז הנחה חייב להיות בין 0 ל-100";
    if (Math.abs(Math.round(t.discount_percent * 100) - t.discount_percent * 100) > 1e-9) return "עד שתי ספרות אחרי הנקודה";
    if (seen.has(t.min_quantity)) return "קיימות מדרגות כפולות לאותו סף";
    seen.add(t.min_quantity);
  }
  return null;
}

export const formatILS = (agorot: number) =>
  `₪${(agorot / 100).toLocaleString("he-IL", { minimumFractionDigits: agorot % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/**
 * Cheapest orderable build of a kit type (for "starting from" prices in the catalog):
 * walks the fields in order and picks the cheapest allowed option (and size) for each
 * required component field. Optional fields stay empty.
 */
export function cheapestSelections(
  kitType: ResolverKitType,
  components: Map<string, ResolverComponent> | Record<string, ResolverComponent>,
): Selections {
  const comps = toMap(components);
  const sel: Selections = {};
  for (const f of kitType.fields) {
    if (!f.required) continue;
    const r = resolveKit({ kitType, components: comps, selections: sel });
    const rf = r.fields.find((x) => x.field.id === f.id);
    if (!rf || !rf.visible) continue;
    if (f.input_type === "component") {
      let best: { id: string; size: string | null; price: number } | null = null;
      for (const cid of rf.allowed_component_ids) {
        const c = comps.get(cid)!;
        const trial = resolveKit({ kitType, components: comps, selections: { ...sel, [f.id]: { kind: "component", component_id: cid } } });
        const sizes = c.sizes.length ? trial.fields.find((x) => x.field.id === f.id)!.allowed_size_ids : [null];
        for (const sid of sizes) {
          const p = effectivePrice(c, sid);
          if (!best || p < best.price) best = { id: cid, size: sid, price: p };
        }
      }
      if (best) sel[f.id] = { kind: "component", component_id: best.id, size_id: best.size };
    } else if (f.input_type === "choice" && f.options?.length) {
      const o = [...f.options].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0];
      sel[f.id] = { kind: "choice", option_id: o.id };
    } else if (f.input_type === "personalization") {
      const r2 = rf.allowed_component_ids[0];
      sel[f.id] = r2
        ? { kind: "personalization", mode: "pool", component_id: r2 }
        : { kind: "personalization", mode: "file", text: "בהמשך" };
    } else if (f.input_type === "text") sel[f.id] = { kind: "text", value: "-" };
    else if (f.input_type === "file") sel[f.id] = { kind: "file", later: true };
  }
  return sel;
}

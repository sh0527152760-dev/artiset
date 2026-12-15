import { describe, expect, it } from "vitest";
import { applyPercent, discountFor, priceLine, priceOrder, validateTiers, type PricingSettings } from "@/lib/pricing/pricing";
import { combinationKey, defaultSelections, resolveKit, type ResolverComponent, type ResolverKitType } from "@/lib/builder/resolve";
import type { KitField } from "@/lib/types";

// ---- fixture catalog (dev-only numbers, not real prices) ----
const T = { base: "t-base", sticker: "t-sticker", loops: "t-loops", tassel: "t-tassel", sentence: "t-sent" };
const GOLD = "c-gold";
const SILVER = "c-silver";
const YELLOW = "c-yellow";

const S3 = "s-3cm";
const S5 = "s-5cm";

const comps: ResolverComponent[] = [
  {
    id: "circle",
    type_id: T.base,
    name: "עיגול",
    price: 500,
    is_available: true,
    color_tag_id: null,
    sizes: [
      { id: S3, label: "3 ס״מ", price: 400, cost: 100, is_available: true },
      { id: S5, label: "5 ס״מ", price: null, cost: null, is_available: true },
    ],
    cost: 150,
  },
  { id: "heart", type_id: T.base, name: "לב", price: 600, is_available: true, color_tag_id: null, sizes: [{ id: "s-h", label: "4 ס״מ", price: 0, is_available: true }] },
  { id: "blocked", type_id: T.base, name: "חסום", price: 600, is_available: true, color_tag_id: null, sizes: [{ id: "s-b", label: "4", price: null, is_available: false }] },
  { id: "st-small", type_id: T.sticker, name: "מדבקה קטנה", price: 100, is_available: true, color_tag_id: null, sizes: [] },
  { id: "st-big", type_id: T.sticker, name: "מדבקה גדולה", price: 200, is_available: true, color_tag_id: null, sizes: [] },
  { id: "st-off", type_id: T.sticker, name: "לא זמינה", price: 200, is_available: false, color_tag_id: null, sizes: [] },
  { id: "loop-gold", type_id: T.loops, name: "זהב", price: 50, is_available: true, color_tag_id: GOLD, sizes: [] },
  { id: "loop-silver", type_id: T.loops, name: "כסף", price: 60, is_available: true, color_tag_id: SILVER, sizes: [] },
  { id: "tassel-yellow", type_id: T.tassel, name: "צהוב", price: 300, is_available: true, color_tag_id: YELLOW, sizes: [], base_color_ids: [GOLD, SILVER] },
  { id: "tassel-goldonly", type_id: T.tassel, name: "ירוק", price: 300, is_available: true, color_tag_id: "c-green", sizes: [], base_color_ids: [GOLD] },
  { id: "sent-1", type_id: T.sentence, name: "משפט", text: "שנה טובה", price: 80, is_available: true, color_tag_id: null, sizes: [] } as ResolverComponent,
];
const map = new Map(comps.map((c) => [c.id, c]));

const fields: KitField[] = [
  { id: "base", label: "משטח", input_type: "component", component_type_id: T.base, required: true, quantity: 1 },
  {
    id: "sticker",
    label: "מדבקה",
    input_type: "component",
    component_type_id: T.sticker,
    required: true,
    quantity: 2,
    conditions: { compatibility: [{ when: { field_id: "base", size_ids: [S3] }, allowed_component_ids: ["st-small"] }] },
  },
  { id: "loops", label: "לולאות", input_type: "component", component_type_id: T.loops, required: false, quantity: 2 },
  {
    id: "tassel",
    label: "גדיל",
    input_type: "component",
    component_type_id: T.tassel,
    required: false,
    quantity: 1,
    base_color_from_field_id: "loops",
  },
  {
    id: "personal",
    label: "משפט אישי",
    input_type: "personalization",
    component_type_id: T.sentence,
    required: false,
    quantity: 1,
    pricing: { per_unit: 100, one_time: 2000 },
  },
  {
    id: "extra",
    label: "הערה לחריטה",
    input_type: "text",
    required: false,
    quantity: 1,
    conditions: { show_if: [{ field_id: "personal", has_value: true }] },
  },
];
const kit: ResolverKitType = { id: "kt", fields, base_price: 1000, min_quantity: 10 };
const noDiscount: PricingSettings = { discount_tiers: [], discount_scope: "line", special_price_stacks_with_discount: false };
const tiers: PricingSettings = {
  discount_tiers: [
    { min_quantity: 20, discount_percent: 5 },
    { min_quantity: 50, discount_percent: 10 },
    { min_quantity: 100, discount_percent: 12.5 },
  ],
  discount_scope: "line",
  special_price_stacks_with_discount: false,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sel = (o: Record<string, unknown>) => o as any;

describe("discount tiers", () => {
  it("picks the highest threshold not above the quantity", () => {
    expect(discountFor(tiers.discount_tiers, 19)).toBe(0);
    expect(discountFor(tiers.discount_tiers, 20)).toBe(5);
    expect(discountFor(tiers.discount_tiers, 99)).toBe(10);
    expect(discountFor(tiers.discount_tiers, 500)).toBe(12.5);
  });
  it("rounds to the agora (half up)", () => {
    expect(applyPercent(1999, 12.5)).toBe(1749); // 1749.125
    expect(applyPercent(1000, 12.5)).toBe(875);
    expect(applyPercent(3, 50)).toBe(2); // 1.5 -> 2
  });
  it("validates tiers", () => {
    expect(validateTiers([{ min_quantity: 10, discount_percent: 5 }, { min_quantity: 10, discount_percent: 6 }])).toMatch(/כפולות/);
    expect(validateTiers([{ min_quantity: 0, discount_percent: 5 }])).not.toBeNull();
    expect(validateTiers([{ min_quantity: 5, discount_percent: 101 }])).not.toBeNull();
    expect(validateTiers([{ min_quantity: 5, discount_percent: 0.29 }])).toBeNull();
  });
});

describe("sizes", () => {
  it("size price replaces the component price; null falls back; 0 is valid", () => {
    const a = priceLine({ kitType: kit, quantity: 10, selections: sel({ base: { kind: "component", component_id: "circle", size_id: S3 }, sticker: { kind: "component", component_id: "st-small" } }) }, map, noDiscount);
    expect(a.errors).toEqual([]);
    expect(a.unit_price_before_discount).toBe(1000 + 400 + 2 * 100);
    const b = priceLine({ kitType: kit, quantity: 10, selections: sel({ base: { kind: "component", component_id: "circle", size_id: S5 }, sticker: { kind: "component", component_id: "st-big" } }) }, map, noDiscount);
    expect(b.unit_price_before_discount).toBe(1000 + 500 + 2 * 200);
    const c = priceLine({ kitType: kit, quantity: 10, selections: sel({ base: { kind: "component", component_id: "heart" }, sticker: { kind: "component", component_id: "st-big" } }) }, map, noDiscount);
    // single size auto-selected, price 0 (not null) is used
    expect(c.resolve.selections.base).toEqual({ kind: "component", component_id: "heart", size_id: "s-h" });
    expect(c.unit_price_before_discount).toBe(1000 + 0 + 400);
  });
  it("requires a size when several are available", () => {
    const r = resolveKit({ kitType: kit, components: map, selections: sel({ base: { kind: "component", component_id: "circle" } }) });
    expect(r.errors.map((e) => e.code)).toContain("size_required");
  });
  it("rejects a size that belongs to another component", () => {
    const r = resolveKit({ kitType: kit, components: map, selections: sel({ base: { kind: "component", component_id: "heart", size_id: S3 } }) });
    expect(r.cleared.map((e) => e.code)).toContain("invalid_size");
    expect(r.errors.map((e) => e.code)).toContain("required_missing");
  });
  it("a component whose sizes are all unavailable is not orderable", () => {
    const r = resolveKit({ kitType: kit, components: map, selections: sel({ base: { kind: "component", component_id: "blocked" } }) });
    expect(r.cleared.map((e) => e.code)).toContain("not_orderable");
    expect(r.fields[0].allowed_component_ids).not.toContain("blocked");
  });
  it("component without sizes needs no size", () => {
    const r = resolveKit({ kitType: kit, components: map, selections: sel({ sticker: { kind: "component", component_id: "st-big", size_id: S3 } }) });
    expect(r.cleared.map((e) => e.code)).toContain("invalid_size");
  });
});

describe("conditions", () => {
  it("restricts stickers by base size and clears an incompatible choice after a size change", () => {
    const s = sel({ base: { kind: "component", component_id: "circle", size_id: S3 }, sticker: { kind: "component", component_id: "st-big" } });
    const r = resolveKit({ kitType: kit, components: map, selections: s });
    expect(r.fields[1].allowed_component_ids).toEqual(["st-small"]);
    expect(r.cleared).toEqual([expect.objectContaining({ field_id: "sticker", code: "incompatible_component" })]);
    expect(r.errors.map((e) => e.code)).toContain("required_missing");
    const ok = resolveKit({ kitType: kit, components: map, selections: { ...s, base: { kind: "component", component_id: "circle", size_id: S5 } } });
    expect(ok.errors).toEqual([]);
  });
  it("hides fields by condition and drops their values", () => {
    const r = resolveKit({ kitType: kit, components: map, selections: sel({ extra: { kind: "text", value: "x" } }) });
    expect(r.fields.find((f) => f.field.id === "extra")!.visible).toBe(false);
    expect(r.selections.extra).toBeUndefined();
  });
  it("unavailable component is rejected", () => {
    const r = resolveKit({ kitType: kit, components: map, selections: sel({ sticker: { kind: "component", component_id: "st-off" } }) });
    expect(r.cleared.map((c) => c.code)).toContain("unavailable_component");
  });
});

describe("tassel base color", () => {
  const base = { base: { kind: "component", component_id: "heart" }, sticker: { kind: "component", component_id: "st-big" } };
  it("derives the base from the loops color (internal only)", () => {
    const r = resolveKit({ kitType: kit, components: map, internal: true, selections: sel({ ...base, loops: { kind: "component", component_id: "loop-silver" }, tassel: { kind: "component", component_id: "tassel-yellow" } }) });
    expect(r.base_colors).toEqual([{ field_id: "tassel", base_color_id: SILVER, needs_admin_decision: false }]);
    const pub = resolveKit({ kitType: kit, components: map, selections: sel({ ...base, loops: { kind: "component", component_id: "loop-silver" }, tassel: { kind: "component", component_id: "tassel-yellow" } }) });
    expect(pub.base_colors).toEqual([]);
  });
  it("blocks an unavailable combination", () => {
    const r = resolveKit({ kitType: kit, components: map, internal: true, selections: sel({ ...base, loops: { kind: "component", component_id: "loop-silver" }, tassel: { kind: "component", component_id: "tassel-goldonly" } }) });
    expect(r.errors.map((e) => e.code)).toContain("base_color_blocked");
  });
  it("without loops: uses the default, otherwise flags an admin decision", () => {
    const r = resolveKit({ kitType: kit, components: map, internal: true, selections: sel({ ...base, tassel: { kind: "component", component_id: "tassel-yellow" } }) });
    expect(r.base_colors[0]).toEqual({ field_id: "tassel", base_color_id: null, needs_admin_decision: true });
    expect(r.errors).toEqual([]);
    const kit2 = { ...kit, fields: kit.fields.map((f) => (f.id === "tassel" ? { ...f, default_base_color_id: GOLD } : f)) };
    const r2 = resolveKit({ kitType: kit2, components: map, internal: true, selections: sel({ ...base, tassel: { kind: "component", component_id: "tassel-yellow" } }) });
    expect(r2.base_colors[0].base_color_id).toBe(GOLD);
  });
});

describe("line and order pricing", () => {
  const s = sel({ base: { kind: "component", component_id: "circle", size_id: S5 }, sticker: { kind: "component", component_id: "st-big" } });
  it("quantity discount, minimum and integer quantity", () => {
    const l = priceLine({ kitType: kit, quantity: 50, selections: s }, map, tiers);
    expect(l.unit_price_before_discount).toBe(1900);
    expect(l.discount_percent).toBe(10);
    expect(l.unit_price_after_discount).toBe(1710);
    expect(l.line_total).toBe(1710 * 50);
    expect(priceLine({ kitType: kit, quantity: 5, selections: s }, map, tiers).errors.map((e) => e.code)).toContain("below_min_quantity");
    expect(priceLine({ kitType: kit, quantity: 10.5, selections: s }, map, tiers).errors.map((e) => e.code)).toContain("invalid_quantity");
  });
  it("one-time charges and personalization add-ons are not discounted", () => {
    const l = priceLine({ kitType: kit, quantity: 100, selections: { ...s, personal: { kind: "personalization", mode: "custom", text: "מזל טוב" } } }, map, tiers);
    expect(l.unit_price_before_discount).toBe(1900 + 100);
    expect(l.unit_price_after_discount).toBe(applyPercent(2000, 12.5));
    expect(l.one_time_charges).toEqual([{ label: "משפט אישי", amount: 2000 }]);
    expect(l.line_total).toBe(1750 * 100 + 2000);
  });
  it("special price applies only to the original combination and does not stack by default", () => {
    const rk = { id: "rk", selections: s, special_price: 1500 };
    const same = priceLine({ kitType: kit, quantity: 50, selections: s, readyKit: rk }, map, tiers);
    expect(same.special_price_applied).toBe(true);
    expect(same.unit_price_after_discount).toBe(1500);
    const changed = priceLine({ kitType: kit, quantity: 50, readyKit: rk, selections: { ...s, base: { kind: "component", component_id: "circle", size_id: S3 }, sticker: { kind: "component", component_id: "st-small" } } }, map, tiers);
    expect(changed.special_price_applied).toBe(false);
    const stacking = priceLine({ kitType: kit, quantity: 50, selections: s, readyKit: rk }, map, { ...tiers, special_price_stacks_with_discount: true });
    expect(stacking.unit_price_after_discount).toBe(1350);
  });
  it("order: unknown shipping makes the total non-final; order-scope discount uses all kits", () => {
    const o = priceOrder({ lines: [{ kitType: kit, quantity: 10, selections: s }, { kitType: kit, quantity: 10, selections: s }], shipping_required: true, shipping_price: null, order_charges: [{ label: "x", amount: 500 }] }, map, { ...tiers, discount_scope: "order" });
    expect(o.total_kits).toBe(20);
    expect(o.lines[0].discount_percent).toBe(5);
    expect(o.is_final).toBe(false);
    expect(o.total).toBe(o.subtotal + 500);
    const lineScope = priceOrder({ lines: [{ kitType: kit, quantity: 10, selections: s }] }, map, tiers);
    expect(lineScope.lines[0].discount_percent).toBe(0);
    expect(lineScope.is_final).toBe(true);
  });
  it("missing required component makes the line invalid", () => {
    const o = priceOrder({ lines: [{ kitType: kit, quantity: 10, selections: sel({}) }] }, map, tiers);
    expect(o.valid).toBe(false);
  });
});

describe("helpers", () => {
  it("defaults and combination key", () => {
    const k2 = { ...kit, fields: kit.fields.map((f) => (f.id === "base" ? { ...f, default_component_id: "circle", default_size_id: S3 } : f)) };
    expect(defaultSelections(k2)).toEqual({ base: { kind: "component", component_id: "circle", size_id: S3 } });
    expect(combinationKey(kit, sel({ base: { kind: "component", component_id: "circle", size_id: S3 } }))).toContain("base=circle/" + S3);
  });
});

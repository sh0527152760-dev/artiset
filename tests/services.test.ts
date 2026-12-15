import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db, resetDb, closeDb } from "./db";
import { createTag, deleteTag, listTags } from "@/server/services/tags";
import {
  bulkCreateComponents,
  bulkEditComponents,
  createComponent,
  createComponentType,
  deleteComponent,
  duplicateComponent,
  existingNames,
  listComponents,
  saveColorPool,
  updateComponent,
} from "@/server/services/components";
import {
  createKitType,
  createReadyKit,
  duplicateReadyKit,
  setReadyKitsPublished,
  updateKitType,
  updateReadyKit,
} from "@/server/services/kits";
import { publicCatalog } from "@/server/services/catalog";
import { computeQuote } from "@/server/services/quote";
import { setSetting } from "@/server/services/settings";

afterAll(async () => closeDb());
beforeEach(async () => resetDb());

async function colors() {
  const gold = await createTag({ name: "זהב", group: "color" }, db());
  const silver = await createTag({ name: "כסף", group: "color" }, db());
  const yellow = await createTag({ name: "צהוב", group: "color" }, db());
  const green = await createTag({ name: "ירוק", group: "color" }, db());
  return { gold, silver, yellow, green };
}

describe("tags", () => {
  it("does not duplicate and protects colors used by pools", async () => {
    const a = await createTag({ name: "חנוכה", group: "occasion" }, db());
    const b = await createTag({ name: "חנוכה", group: "occasion" }, db());
    expect(a.id).toBe(b.id);
    const { yellow } = await colors();
    const pool = await createComponentType({ name: "גדילים", display_type: "color_symbol" }, db());
    await saveColorPool(pool.id, { colors: [{ color_tag_id: yellow.id, selected: true, price: 300 }] }, db());
    await expect(deleteTag(yellow.id, db())).rejects.toThrow(/מאגר צבעים/);
    await deleteTag(a.id, db());
    expect((await listTags(db())).some((t) => t.id === a.id)).toBe(false);
  });
});

describe("color pools", () => {
  it("marking creates one row per (pool, color); unmark disables; re-mark restores the same id", async () => {
    const { gold, silver, yellow, green } = await colors();
    const tassels = await createComponentType({ name: "גדילים", display_type: "color_symbol" }, db());
    const loops = await createComponentType({ name: "לולאות", display_type: "color_symbol" }, db());
    let items = await saveColorPool(
      tassels.id,
      {
        colors: [
          { color_tag_id: green.id, selected: true, price: 300, base_color_ids: [gold.id, silver.id] },
          { color_tag_id: yellow.id, selected: true, price: 300, base_color_ids: [gold.id, silver.id] },
        ],
      },
      db(),
    );
    expect(items.map((i) => i.name).sort()).toEqual(["ירוק", "צהוב"]);
    const yellowId = items.find((i) => i.color_tag_id === yellow.id)!.id;
    // independent pool, independent prices
    await saveColorPool(loops.id, { colors: [{ color_tag_id: gold.id, selected: true, price: 50 }, { color_tag_id: silver.id, selected: true, price: 60 }] }, db());
    items = await saveColorPool(tassels.id, { colors: [{ color_tag_id: yellow.id, selected: false, price: 300 }] }, db());
    expect(items.find((i) => i.id === yellowId)!.is_available).toBe(false);
    items = await saveColorPool(tassels.id, { colors: [{ color_tag_id: yellow.id, selected: true, price: 350 }] }, db());
    expect(items.filter((i) => i.color_tag_id === yellow.id)).toHaveLength(1);
    expect(items.find((i) => i.color_tag_id === yellow.id)).toMatchObject({ id: yellowId, is_available: true, price: 350 });
    // no manual creation, no non-color tags
    await expect(createComponent({ type_id: tassels.id, name: "x", price: 1 }, db())).rejects.toThrow(/צבעים/);
    const style = await createTag({ name: "מודרני", group: "style" }, db());
    await expect(saveColorPool(tassels.id, { colors: [{ color_tag_id: style.id, selected: true, price: 1 }] }, db())).rejects.toThrow(/צבע/);
  });
});

describe("components, sizes and bulk", () => {
  it("bulk upload of 30 items is idempotent on retry and reports per-item errors", async () => {
    const pool = await createComponentType({ name: "מדבקות", display_type: "gallery" }, db());
    const items = Array.from({ length: 30 }, (_, i) => ({ id: randomUUID(), name: `מדבקה ${i + 1}`, price: 100 }));
    items[7] = { ...items[7], name: "" }; // invalid item
    const first = await bulkCreateComponents({ type_id: pool.id, items }, db());
    expect(first.filter((r) => r.status === "created")).toHaveLength(29);
    expect(first[7].status).toBe("error");
    // retry only the failed one (fixed) + accidentally resend a created one
    const retry = await bulkCreateComponents({ type_id: pool.id, items: [{ ...items[7], name: "מדבקה 8" }, items[0]] }, db());
    expect(retry.map((r) => r.status)).toEqual(["created", "exists"]);
    expect(await listComponents(pool.id, {}, db())).toHaveLength(30);
    expect(await existingNames(pool.id, ["מדבקה 3", "חדשה"], db())).toEqual(["מדבקה 3"]);
  });

  it("bulk sentences (text pool) and bulk edit", async () => {
    const pool = await createComponentType({ name: "משפטים", display_type: "text" }, db());
    const lines = ["שנה טובה", "חג שמח", "מזל טוב"];
    const res = await bulkCreateComponents({ type_id: pool.id, items: lines.map((t) => ({ id: randomUUID(), text: t, price: 0 })) }, db());
    expect(res.every((r) => r.status === "created")).toBe(true);
    const tag = await createTag({ name: "חגים", group: "occasion" }, db());
    const ids = res.map((r) => r.id);
    expect(await bulkEditComponents({ ids, set: { price: 150, add_tag_ids: [tag.id], is_hidden: true } }, db())).toBe(3);
    const list = await listComponents(pool.id, { availability: "hidden" }, db());
    expect(list.every((c) => c.price === 150 && c.tag_ids.includes(tag.id))).toBe(true);
    await bulkEditComponents({ ids, set: { add_tag_ids: [tag.id] } }, db());
    expect((await listComponents(pool.id, {}, db()))[0].tag_ids).toEqual([tag.id]);
  });

  it("sizes: removing a used size is blocked; duplicate gets new size ids; used item cannot be deleted", async () => {
    const pool = await createComponentType({ name: "משטחים", display_type: "gallery" }, db());
    const s3 = randomUUID();
    const s5 = randomUUID();
    const circle = await createComponent(
      {
        type_id: pool.id,
        name: "עיגול",
        price: 500,
        sizes: [
          { id: s3, label: "3 ס״מ", price: 400, cost: null, is_available: true },
          { id: s5, label: "5 ס״מ", price: null, cost: null, is_available: true },
        ],
      },
      db(),
    );
    const dup = await duplicateComponent(circle.id, db());
    expect(dup.sizes.map((s) => s.id)).not.toContain(s3);
    await createKitType(
      { name: "מחזיק", fields: [{ id: "base", label: "משטח", input_type: "component", component_type_id: pool.id, required: true, quantity: 1, default_component_id: circle.id, default_size_id: s3 }] },
      db(),
    );
    await expect(updateComponent(circle.id, { sizes: circle.sizes.filter((s) => s.id !== s3) }, db())).rejects.toThrow(/בשימוש/);
    await updateComponent(circle.id, { sizes: circle.sizes.map((s) => (s.id === s3 ? { ...s, is_available: false } : s)) }, db());
    await expect(deleteComponent(circle.id, db())).rejects.toThrow(/בשימוש/);
    await deleteComponent(dup.id, db());
  });
});

describe("kit types, ready kits and quotes", () => {
  async function setup() {
    const { gold, silver, yellow, green } = await colors();
    const bases = await createComponentType({ name: "משטחים", display_type: "gallery" }, db());
    const stickers = await createComponentType({ name: "מדבקות", display_type: "gallery" }, db());
    const loops = await createComponentType({ name: "לולאות", display_type: "color_symbol" }, db());
    const tassels = await createComponentType({ name: "גדילים", display_type: "color_symbol" }, db());
    const s3 = randomUUID();
    const s5 = randomUUID();
    const circle = await createComponent({ type_id: bases.id, name: "עיגול", price: 500, cost: 120, sizes: [
      { id: s3, label: "3 ס״מ", price: 400, cost: 90, is_available: true },
      { id: s5, label: "5 ס״מ", price: 600, cost: 140, is_available: true },
    ] }, db());
    const small = await createComponent({ type_id: stickers.id, name: "קטנה", price: 100 }, db());
    const big = await createComponent({ type_id: stickers.id, name: "גדולה", price: 200 }, db());
    const loopItems = await saveColorPool(loops.id, { colors: [{ color_tag_id: gold.id, selected: true, price: 50 }, { color_tag_id: silver.id, selected: true, price: 50 }] }, db());
    const tasselItems = await saveColorPool(tassels.id, { colors: [
      { color_tag_id: yellow.id, selected: true, price: 300, base_color_ids: [gold.id, silver.id] },
      { color_tag_id: green.id, selected: true, price: 300, base_color_ids: [gold.id] },
    ] }, db());
    const kt = await createKitType({
      name: "מחזיק מפתחות",
      base_price: 1000,
      min_quantity: 10,
      is_active: true,
      fields: [
        { id: "base", label: "משטח", input_type: "component", component_type_id: bases.id, required: true, quantity: 1 },
        { id: "sticker", label: "מדבקה", input_type: "component", component_type_id: stickers.id, required: true, quantity: 1,
          conditions: { compatibility: [{ when: { field_id: "base", size_ids: [s3] }, allowed_component_ids: [small.id] }] } },
        { id: "loops", label: "לולאות", input_type: "component", component_type_id: loops.id, required: false, quantity: 2 },
        { id: "tassel", label: "גדיל", input_type: "component", component_type_id: tassels.id, required: false, quantity: 1, base_color_from_field_id: "loops" },
      ],
    }, db());
    const L = (c: string) => loopItems.find((i) => i.color_tag_id === c)!.id;
    const Tz = (c: string) => tasselItems.find((i) => i.color_tag_id === c)!.id;
    return { kt, circle, small, big, s3, s5, gold, silver, yellow, green, L, Tz, bases };
  }

  it("rejects invalid field definitions (condition referencing a later field)", async () => {
    const { kt } = await setup();
    const bad = [...kt.fields].reverse();
    await expect(updateKitType(kt.id, { fields: bad }, db())).rejects.toThrow(/לפניו/);
  });

  it("ready kit: draft can be incomplete, publish requires orderable; special price only for original", async () => {
    const { kt, circle, big, small, s5, s3 } = await setup();
    const draft = await createReadyKit({ kit_type_id: kt.id, name: "טיוטה", selections: {} }, db());
    expect(draft.is_active).toBe(false);
    await expect(updateReadyKit(draft.id, { is_active: true }, db())).rejects.toThrow(/לא ניתן לפרסם/);
    const selections = { base: { kind: "component", component_id: circle.id, size_id: s5 }, sticker: { kind: "component", component_id: big.id } };
    const rk = await createReadyKit({ kit_type_id: kt.id, name: "ערכת חורף", selections, special_price: 1500, is_active: true }, db());
    expect(rk.is_active).toBe(true);

    const q1 = await computeQuote({ lines: [{ kit_type_id: kt.id, ready_kit_id: rk.id, selections, quantity: 10 }] }, {}, db());
    expect(q1.valid).toBe(true);
    expect(q1.lines[0].special_price_applied).toBe(true);
    expect(q1.lines[0].unit_price_after_discount).toBe(1500);
    // change size -> regular pricing and dependent sticker must be re-chosen
    const q2 = await computeQuote({ lines: [{ kit_type_id: kt.id, ready_kit_id: rk.id, quantity: 10, selections: { ...selections, base: { kind: "component", component_id: circle.id, size_id: s3 } } }] }, {}, db());
    expect(q2.valid).toBe(false);
    expect(q2.lines[0].cleared[0].code).toBe("incompatible_component");
    const q3 = await computeQuote({ lines: [{ kit_type_id: kt.id, ready_kit_id: rk.id, quantity: 10, selections: { base: { kind: "component", component_id: circle.id, size_id: s3 }, sticker: { kind: "component", component_id: small.id } } }] }, {}, db());
    expect(q3.lines[0].special_price_applied).toBe(false);
    expect(q3.lines[0].unit_price_before_discount).toBe(1000 + 400 + 100);
    // public quote does not leak cost or base color
    expect(JSON.stringify(q3)).not.toMatch(/unit_cost|base_color/);

    // series: 3 copies, each a draft with its own name
    const copies = await duplicateReadyKit(rk.id, { copies: [{ name: "א" }, { name: "ב" }, { name: "ג", selections: { sticker: { kind: "component", component_id: small.id } } }] }, db());
    expect(copies.map((c) => [c.name, c.is_active])).toEqual([["א", false], ["ב", false], ["ג", false]]);
    const pub = await setReadyKitsPublished(copies.map((c) => c.id), true, db());
    expect(pub).toEqual(copies.map((c) => ({ id: c.id, ok: true })));
  });

  it("tassel base follows the loops; blocked combination rejected; admin sees base color", async () => {
    const { kt, circle, big, s5, gold, silver, yellow, green, L, Tz } = await setup();
    const sel = (loop: string, tassel: string) => ({
      base: { kind: "component", component_id: circle.id, size_id: s5 },
      sticker: { kind: "component", component_id: big.id },
      loops: { kind: "component", component_id: L(loop) },
      tassel: { kind: "component", component_id: Tz(tassel) },
    });
    const q = await computeQuote({ lines: [{ kit_type_id: kt.id, selections: sel(silver.id, yellow.id), quantity: 10 }] }, { admin: true }, db());
    expect(q.valid).toBe(true);
    expect((q.lines[0] as { base_colors: unknown[] }).base_colors).toEqual([{ field_id: "tassel", base_color_id: silver.id, needs_admin_decision: false }]);
    const blocked = await computeQuote({ lines: [{ kit_type_id: kt.id, selections: sel(silver.id, green.id), quantity: 10 }] }, {}, db());
    expect(blocked.valid).toBe(false);
    const okGold = await computeQuote({ lines: [{ kit_type_id: kt.id, selections: sel(gold.id, green.id), quantity: 10 }] }, {}, db());
    expect(okGold.valid).toBe(true);
    expect(okGold.lines[0].unit_price_before_discount).toBe(1000 + 600 + 200 + 2 * 50 + 300);
  });

  it("discount tiers from settings; public catalog hides cost, hidden items and internal fields", async () => {
    const { kt, circle, big, s5, bases } = await setup();
    await expect(setSetting("pricing", { discount_tiers: [{ min_quantity: 20, discount_percent: 5 }, { min_quantity: 20, discount_percent: 7 }], discount_scope: "line", special_price_stacks_with_discount: false }, db())).rejects.toThrow();
    await setSetting("pricing", { discount_tiers: [{ min_quantity: 20, discount_percent: 5 }], discount_scope: "line", special_price_stacks_with_discount: false }, db());
    const selections = { base: { kind: "component", component_id: circle.id, size_id: s5 }, sticker: { kind: "component", component_id: big.id } };
    const q = await computeQuote({ lines: [{ kit_type_id: kt.id, selections, quantity: 20 }] }, {}, db());
    expect(q.lines[0].discount_percent).toBe(5);
    expect(q.lines[0].unit_price_after_discount).toBe(1710);

    await createComponent({ type_id: bases.id, name: "סודי", price: 1, is_hidden: true }, db());
    const cat = await publicCatalog(db());
    const s = JSON.stringify(cat);
    expect(s).not.toMatch(/"cost"|base_color_ids|source_file|סודי/);
    expect(cat.kit_types[0].fields.every((f) => !f.base_color_from_field_id)).toBe(true);
  });
});

describe("partial updates", () => {
  it("do not reset omitted fields to defaults", async () => {
    const pool = await createComponentType({ name: "מדבקות", display_type: "gallery", selection_label: "בחרי" }, db());
    const tag = await createTag({ name: "חורף", group: "occasion" }, db());
    const c = await createComponent({ type_id: pool.id, name: "שלג", price: 300, tag_ids: [tag.id] }, db());
    const u = await updateComponent(c.id, { price: 350 }, db());
    expect(u).toMatchObject({ price: 350, name: "שלג", tag_ids: [tag.id], is_available: true });
  });
});

describe("public catalog prices and shipping", () => {
  it("gives starting prices at the minimum quantity and marks quotes without known shipping as not final", async () => {
    const pool = await createComponentType({ name: "משטחים", display_type: "gallery" }, db());
    const sA = randomUUID();
    const sB = randomUUID();
    await createComponent({ type_id: pool.id, name: "יקר", price: 900 }, db());
    await createComponent({ type_id: pool.id, name: "עם מידות", price: 800, sizes: [
      { id: sA, label: "קטן", price: 300, cost: null, is_available: true },
      { id: sB, label: "גדול", price: 1000, cost: null, is_available: true },
    ] }, db());
    const kt = await createKitType({ name: "סימנייה", base_price: 100, min_quantity: 20, is_active: true, fields: [
      { id: "base", label: "משטח", input_type: "component", component_type_id: pool.id, required: true, quantity: 1 },
    ] }, db());
    const cat = await publicCatalog(db());
    expect(cat.kit_types[0]).toMatchObject({ price_from: 400, price_quantity: 20, orderable: true });

    await setSetting("shipping", { options: [
      { id: "pickup", label: "איסוף", price: 0, requires_address: false },
      { id: "courier", label: "שליח", price: null, requires_address: true },
    ] }, db());
    const line = { kit_type_id: kt.id, quantity: 20, selections: { base: { kind: "component", component_id: (cat.components.find((c) => c.name === "יקר"))!.id } } };
    const none = await computeQuote({ lines: [line] }, {}, db());
    expect(none.is_final).toBe(false);
    const pickup = await computeQuote({ lines: [line], shipping_option_id: "pickup" }, {}, db());
    expect(pickup).toMatchObject({ is_final: true, total: 1000 * 20 });
    const courier = await computeQuote({ lines: [line], shipping_option_id: "courier" }, {}, db());
    expect(courier.is_final).toBe(false);
    await expect(computeQuote({ lines: [line], shipping_option_id: "nope" }, {}, db())).rejects.toThrow();
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db, resetDb, closeDb } from "./db";
import { createTag } from "@/server/services/tags";
import { createComponent, createComponentType, saveColorPool, updateComponent } from "@/server/services/components";
import { createKitType } from "@/server/services/kits";
import { setSetting } from "@/server/services/settings";
import {
  createManualOrder,
  duplicateOrder,
  getOrder,
  listCustomers,
  listOrders,
  setOrderStatus,
  sniffFileType,
  submitWebsiteOrder,
  updateOrder,
} from "@/server/services/orders";
import {
  bulkPurchaseStatus,
  createManualPurchase,
  importFromOrders,
  importPreview,
  listPurchases,
  updatePurchase,
} from "@/server/services/purchasing";
import { consolidate, prepList } from "@/lib/orders";

afterAll(async () => closeDb());
beforeEach(async () => resetDb());

const future = (days: number) => new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

async function setup() {
  const gold = await createTag({ name: "זהב", group: "color" }, db());
  const silver = await createTag({ name: "כסף", group: "color" }, db());
  const yellow = await createTag({ name: "צהוב", group: "color" }, db());
  const bases = await createComponentType({ name: "משטחים", display_type: "gallery" }, db());
  const loops = await createComponentType({ name: "לולאות", display_type: "color_symbol" }, db());
  const tassels = await createComponentType({ name: "גדילים", display_type: "color_symbol" }, db());
  const s3 = randomUUID();
  const s5 = randomUUID();
  const circle = await createComponent({ type_id: bases.id, name: "עיגול אקריל", price: 500, cost: 100, sizes: [
    { id: s3, label: "3 ס״מ", price: 400, cost: 80, is_available: true },
    { id: s5, label: "5 ס״מ", price: 600, cost: 120, is_available: true },
  ] }, db());
  const loopItems = await saveColorPool(loops.id, { colors: [
    { color_tag_id: gold.id, selected: true, price: 50 },
    { color_tag_id: silver.id, selected: true, price: 50 },
  ] }, db());
  const tasselItems = await saveColorPool(tassels.id, { colors: [
    { color_tag_id: yellow.id, selected: true, price: 300, base_color_ids: [gold.id, silver.id] },
  ] }, db());
  const kt = await createKitType({ name: "מחזיק מפתחות", base_price: 1000, min_quantity: 10, is_active: true, fields: [
    { id: "base", label: "משטח", input_type: "component", component_type_id: bases.id, required: true, quantity: 1 },
    { id: "loops", label: "לולאות", input_type: "component", component_type_id: loops.id, required: true, quantity: 2 },
    { id: "tassel", label: "גדיל", input_type: "component", component_type_id: tassels.id, required: true, quantity: 1, base_color_from_field_id: "loops" },
    { id: "name", label: "שם", input_type: "text", required: false, quantity: 1 },
  ] }, db());
  await setSetting("shipping", { options: [
    { id: "pickup", label: "איסוף", price: 0, requires_address: false },
    { id: "courier", label: "שליח", price: null, requires_address: true },
  ] }, db());
  const loop = (c: string) => loopItems.find((i) => i.color_tag_id === c)!.id;
  const tassel = tasselItems[0].id;
  const sel = (size: string, loopColor: string) => ({
    base: { kind: "component", component_id: circle.id, size_id: size },
    loops: { kind: "component", component_id: loop(loopColor) },
    tassel: { kind: "component", component_id: tassel },
    name: { kind: "text", value: "כיתה ג׳" },
  });
  return { kt, circle, s3, s5, gold, silver, yellow, sel };
}

function submission(kt: { id: string }, lines: { selections: unknown; quantity: number; id?: string }[], expected: number, extra: Record<string, unknown> = {}) {
  return {
    source_request_id: randomUUID(),
    form: {
      customer_name: "דנה כהן",
      email: "Dana@Example.com",
      phone: "050-1234567",
      organization: "בית ספר הדר",
      shipping_option_id: "pickup",
      address: { city: "", street: "", notes: "" },
      target_date: future(30),
      event_date: "",
      notes: "",
      accept_terms: true,
    },
    lines: lines.map((l) => ({ kit_type_id: kt.id, ...l })),
    expected_total: expected,
    files: [],
    ...extra,
  };
}

const unit = (size: 400 | 600) => 1000 + size + 2 * 50 + 300;

describe("website order intake", () => {
  it("stores a full snapshot, is idempotent, and rejects a reused id with another payload", async () => {
    const { kt, s5, silver, sel } = await setup();
    const lineId = randomUUID();
    const p = submission(kt, [{ id: lineId, selections: sel(s5, silver.id), quantity: 10 }], unit(600) * 10, { files: [{ item_id: lineId }] });
    const r1 = await submitWebsiteOrder(p, [{ name: "logo.png", type: "image/png", buf: PNG }], db());
    expect(r1.duplicate).toBe(false);
    expect(r1.order_number).toMatch(/^\d+$/);
    const r2 = await submitWebsiteOrder(p, [{ name: "logo.png", type: "image/png", buf: PNG }], db());
    expect(r2).toMatchObject({ duplicate: true, order_id: r1.order_id, order_number: r1.order_number });
    const changed = { ...p, form: { ...p.form, customer_name: "מישהו אחר" } };
    await expect(submitWebsiteOrder(changed, [{ name: "logo.png", type: "image/png", buf: PNG }], db())).rejects.toThrow(/פרטים אחרים/);
    expect((await listOrders({}, db())).length).toBe(1);

    const o = await getOrder(r1.order_id, db());
    expect(o.email).toBe("dana@example.com");
    expect(o.total).toBe(unit(600) * 10);
    const line = o.items[0];
    expect(line.attachments).toEqual([o.attachments[0].id]);
    expect(o.attachments[0]).toMatchObject({ item_id: line.id, mime: "image/png", uploaded_by: "customer" });
    const base = line.components.find((c) => c.field_id === "base")!;
    expect(base).toMatchObject({ name: "עיגול אקריל", size_id: s5, size_label: "5 ס״מ", unit_price: 600, unit_cost: 120, type_name: "משטחים" });
    const tassel = line.components.find((c) => c.field_id === "tassel")!;
    expect(tassel).toMatchObject({ color_names: ["צהוב"], base_color_id: silver.id, base_color_name: "כסף" });
    expect(line.personalization).toEqual([{ field_id: "name", label: "שם", value: "כיתה ג׳" }]);
    expect(new Set(line.components.map((c) => c.id)).size).toBe(line.components.length);
  });

  it("rejects a changed price, unknown files, and missing address; catalog changes do not alter the order", async () => {
    const { kt, circle, s5, gold, sel } = await setup();
    const lines = [{ selections: sel(s5, gold.id), quantity: 10 }];
    await expect(submitWebsiteOrder(submission(kt, lines, 1), [], db())).rejects.toThrow(/המחיר עודכן/);
    await expect(
      submitWebsiteOrder(submission(kt, lines, unit(600) * 10, { files: [{ item_id: null }] }), [{ name: "x.exe", type: "", buf: Buffer.from("MZ....") }], db()),
    ).rejects.toThrow(/אינו נתמך/);
    const courier = submission(kt, lines, unit(600) * 10);
    courier.form.shipping_option_id = "courier";
    await expect(submitWebsiteOrder(courier, [], db())).rejects.toThrow(/כתובת/);
    courier.form.address = { city: "חיפה", street: "הנביאים 1", notes: "" };
    const r = await submitWebsiteOrder(courier, [], db());
    expect(r.summary.is_final).toBe(false);

    await updateComponent(circle.id, { name: "שם חדש", price: 9999, sizes: [{ id: s5, label: "גדול", price: 7777, cost: 1, is_available: false }] }, db());
    const o = await getOrder(r.order_id, db());
    expect(o.items[0].components[0]).toMatchObject({ name: "עיגול אקריל", size_label: "5 ס״מ", unit_price: 600 });
    expect(o.total).toBe(unit(600) * 10);
    expect(sniffFileType(PNG)).toBe("image/png");
    expect(sniffFileType(Buffer.from("%PDF-1.7"))).toBe("application/pdf");
  });
});

describe("order management", () => {
  it("status history, documented change after approval, duplicate and derived customers", async () => {
    const { kt, s3, gold, sel } = await setup();
    const o = await createManualOrder({
      customer_name: "גן חבצלת", email: "gan@example.com", phone: "", organization: "", address: null,
      delivery_method: { option_id: null, label: "איסוף", requires_address: false },
      target_date: future(20), event_date: null, confirmed_delivery_date: null, customer_notes: null, admin_notes: null,
      lines: [{ kit_type_id: kt.id, selections: sel(s3, gold.id), quantity: 5 }], shipping_price: 0,
    }, db());
    expect(o.source).toBe("manual");
    expect(o.total).toBe(unit(400) * 5);
    await setOrderStatus(o.id, { status: "approved" }, db());
    await expect(updateOrder(o.id, { items: [{ id: o.items[0].id, quantity: 6 }] }, db())).rejects.toThrow(/סיבת השינוי/);
    const u = await updateOrder(o.id, { items: [{ id: o.items[0].id, quantity: 6 }], extra_charges: [{ label: "אריזה", amount: 500 }], change_note: "הלקוחה ביקשה עוד ערכה" }, db());
    expect(u.total).toBe(unit(400) * 6 + 500);
    expect(u.status_history.map((h) => h.kind)).toEqual(["created", "status", "edit"]);
    const d = await duplicateOrder(o.id, db());
    expect(d.order_number).not.toBe(o.order_number);
    expect(d.status).toBe("new");
    const customers = await listCustomers(undefined, db());
    expect(customers).toHaveLength(1);
    expect(customers[0].orders).toBe(2);
  });
});

describe("prep list and purchasing", () => {
  it("prep merges identical items, separates sizes and tassel bases; purchase import is editable and never duplicated", async () => {
    const { kt, s3, s5, gold, silver, sel } = await setup();
    const o = await createManualOrder({
      customer_name: "בית ספר", email: "s@example.com", phone: "", organization: "", address: null,
      delivery_method: { option_id: null, label: "איסוף", requires_address: false },
      target_date: future(20), event_date: null, confirmed_delivery_date: null, customer_notes: null, admin_notes: null,
      lines: [
        { kit_type_id: kt.id, selections: sel(s3, gold.id), quantity: 60 },
        { kit_type_id: kt.id, selections: sel(s3, silver.id), quantity: 40 },
        { kit_type_id: kt.id, selections: sel(s5, gold.id), quantity: 10 },
      ],
      shipping_price: null,
    }, db());
    const prep = prepList(o.items);
    const circles = prep.filter((r) => r.name === "עיגול אקריל");
    expect(circles.map((r) => [r.size_label, r.quantity])).toEqual(expect.arrayContaining([["3 ס״מ", 100], ["5 ס״מ", 10]]));
    const tassels = prep.filter((r) => r.type_name === "גדילים");
    expect(tassels.map((r) => [r.base_color_name, r.quantity]).sort()).toEqual([["זהב", 70], ["כסף", 40]]);

    const [preview] = await importPreview([o.id], db());
    const c3 = preview.candidates.filter((c) => c.name === "עיגול אקריל" && c.attributes["מידה"] === "3 ס״מ");
    expect(c3.map((c) => c.required_quantity)).toEqual([60, 40]);
    const rows = c3.map((c) => ({
      order_id: o.id, source_item_id: c.source_item_id, source_component_id: c.source_component_id,
      quantity: c.required_quantity === 60 ? 50 : 0, name: c.name, attributes: c.attributes, required_date: future(10),
    }));
    expect(await importFromOrders({ rows }, db())).toEqual({ created: 1, updated: 0 });
    expect(await importFromOrders({ rows }, db())).toEqual({ created: 0, updated: 1 });
    let list = await listPurchases({}, db());
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ required_quantity: 60, quantity: 50, order_number: o.order_number });
    expect((await getOrder(o.id, db())).items[0].quantity).toBe(60);

    // tassels with different bases stay separate in the consolidated view; sizes never merge
    const tas = preview.candidates.filter((c) => c.attributes["סוג"] === "גדילים");
    await importFromOrders({ rows: tas.map((c) => ({ order_id: o.id, source_item_id: c.source_item_id, source_component_id: c.source_component_id, quantity: c.required_quantity, name: c.name, attributes: c.attributes, required_date: future(10) })) }, db());
    const c5 = preview.candidates.find((c) => c.name === "עיגול אקריל" && c.attributes["מידה"] === "5 ס״מ")!;
    await importFromOrders({ rows: [{ order_id: o.id, source_item_id: c5.source_item_id, source_component_id: c5.source_component_id, quantity: 10, name: c5.name, attributes: c5.attributes, required_date: future(8) }] }, db());
    list = await listPurchases({}, db());
    const groups = consolidate(list);
    const tasselGroups = groups.filter((g) => g.attributes["סוג"] === "גדילים");
    expect(tasselGroups.map((g) => [g.attributes["צבע בסיס"], g.quantity]).sort()).toEqual([["זהב", 70], ["כסף", 40]]);
    expect(groups.filter((g) => g.name === "עיגול אקריל")).toHaveLength(2);

    // manual row with catalog size, and free text
    const comp = list.find((r) => r.name === "עיגול אקריל")!;
    await expect(createManualPurchase({ component_id: comp.component_id, size_id: null, name: "עיגול", attributes: {}, quantity: 5, required_date: future(5), purchase_url: "", notes: "" }, db())).rejects.toThrow(/מידה/);
    await createManualPurchase({ component_id: comp.component_id, size_id: s3, name: "עיגול אקריל", attributes: { "מידה": "3 ס״מ" }, quantity: 5, required_date: future(5), purchase_url: "", notes: "למלאי עתידי" }, db());
    await createManualPurchase({ component_id: null, size_id: null, name: "סרט מתנה", attributes: { "צבע": "אדום" }, quantity: 3, required_date: future(5), purchase_url: "https://example.com", notes: "" }, db());

    // source change flags review; editing purchase keeps the order intact
    await updateOrder(o.id, { items: [{ id: o.items[0].id, quantity: 70 }], change_note: "" }, db());
    list = await listPurchases({}, db());
    expect(list.filter((r) => r.source_order_id).every((r) => r.needs_review)).toBe(true);
    await updatePurchase(list[0].id, { needs_review: false, quantity: 55 }, db());
    const bulk = await bulkPurchaseStatus({ ids: list.map((r) => r.id), status: "ordered" }, db());
    expect(bulk.updated).toBe(list.length);
    expect(await listPurchases({}, db())).toHaveLength(0);
    expect(await listPurchases({ status: "ordered" }, db())).toHaveLength(list.length);
  });
});

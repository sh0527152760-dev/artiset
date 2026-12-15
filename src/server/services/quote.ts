import "server-only";
import { inArray } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { kitTypes, readyKits } from "@/db/schema";
import { quoteInput } from "@/lib/validation";
import { priceOrder, type LineInput } from "@/lib/pricing/pricing";
import type { Selections } from "@/lib/types";
import { badRequest } from "@/server/http";
import { getSetting, loadComponents } from "./catalog";

/**
 * Authoritative server-side quote (§4): recomputes everything from the database.
 * `admin` allows inactive kit types / draft ready kits (admin preview).
 * The public output never contains costs or internal base colors.
 */
export async function computeQuote(input: unknown, opts: { admin?: boolean } = {}, db: DB = getDb()) {
  const data = quoteInput.parse(input);
  const ktIds = [...new Set(data.lines.map((l) => l.kit_type_id))];
  const rkIds = [...new Set(data.lines.map((l) => l.ready_kit_id).filter(Boolean) as string[])];
  const [kts, rks, comps, pricing] = await Promise.all([
    db.select().from(kitTypes).where(inArray(kitTypes.id, ktIds)),
    rkIds.length ? db.select().from(readyKits).where(inArray(readyKits.id, rkIds)) : Promise.resolve([]),
    loadComponents(db, { internal: true }),
    getSetting("pricing", db),
  ]);
  const lines: LineInput[] = data.lines.map((l) => {
    const kt = kts.find((k) => k.id === l.kit_type_id && (opts.admin || k.is_active));
    if (!kt) throw badRequest("סוג ערכה לא זמין");
    const rk = l.ready_kit_id ? rks.find((r) => r.id === l.ready_kit_id && (opts.admin || r.is_active)) : null;
    if (l.ready_kit_id && (!rk || rk.kit_type_id !== kt.id)) throw badRequest("ערכה מוכנה לא זמינה");
    return {
      kitType: kt,
      selections: l.selections as Selections,
      quantity: l.quantity,
      readyKit: rk ? { id: rk.id, selections: rk.selections, special_price: rk.special_price } : null,
    };
  });
  const shippingSettings = await getSetting("shipping", db);
  const shipping = data.shipping_option_id ? shippingSettings.options.find((o) => o.id === data.shipping_option_id) : null;
  if (data.shipping_option_id && !shipping) throw badRequest("אפשרות משלוח לא קיימת");
  const q = priceOrder(
    { lines, shipping_required: true, shipping_price: shipping ? shipping.price : null },
    comps,
    pricing,
    { internal: true },
  );
  return {
    valid: q.valid,
    subtotal: q.subtotal,
    discount: q.discount,
    total: q.total,
    is_final: q.is_final,
    total_kits: q.total_kits,
    shipping_price: q.shipping_price,
    shipping_option: shipping ? { id: shipping.id, label: shipping.label, requires_address: shipping.requires_address } : null,
    lines: q.lines.map((l) => ({
      quantity: l.quantity,
      min_quantity: l.min_quantity,
      selections: l.resolve.selections,
      cleared: l.resolve.cleared,
      errors: l.errors,
      special_price_applied: l.special_price_applied,
      unit_price_before_discount: l.unit_price_before_discount,
      discount_percent: l.discount_percent,
      unit_price_after_discount: l.unit_price_after_discount,
      one_time_charges: l.one_time_charges,
      line_total: l.line_total,
      components: l.components.map((c) => ({
        field_id: c.field_id,
        component_id: c.component_id,
        size_id: c.size_id,
        quantity_per_kit: c.quantity_per_kit,
        unit_price: c.unit_price,
        ...(opts.admin ? { unit_cost: c.unit_cost } : {}),
      })),
      ...(opts.admin ? { base_colors: l.resolve.base_colors } : {}),
    })),
  };
}

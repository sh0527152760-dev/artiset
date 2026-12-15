/**
 * The demo has no server: API calls are answered in the browser with the same pure
 * pricing/builder functions the real server uses. Nothing is stored or sent.
 */
import { priceOrder, type LineInput, type PricingSettings } from "@/lib/pricing/pricing";
import type { ResolverComponent } from "@/lib/builder/resolve";
import type { Selections } from "@/lib/types";
import { getSite } from "./site-shim";

const site = getSite();
const comps = new Map(site.components.map((c) => [c.id, c as unknown as ResolverComponent]));
type Shipping = { options: { id: string; label: string; price: number | null; requires_address: boolean }[] };

function quote(body: { lines: { kit_type_id: string; ready_kit_id?: string | null; selections: Selections; quantity: number }[]; shipping_option_id?: string | null }) {
  const lines: LineInput[] = body.lines.map((l) => {
    const kt = site.kit_types.find((k) => k.id === l.kit_type_id);
    if (!kt) throw new Error("סוג ערכה לא זמין");
    const rk = l.ready_kit_id ? site.ready_kits.find((r) => r.id === l.ready_kit_id) : null;
    return {
      kitType: kt,
      selections: l.selections,
      quantity: l.quantity,
      readyKit: rk ? { id: rk.id, selections: rk.selections, special_price: rk.special_price } : null,
    };
  });
  const shipping = (site.settings.shipping as Shipping).options.find((o) => o.id === body.shipping_option_id) ?? null;
  const q = priceOrder(
    { lines, shipping_required: true, shipping_price: shipping ? shipping.price : null },
    comps,
    site.settings.pricing as PricingSettings,
  );
  return {
    valid: q.valid,
    subtotal: q.subtotal,
    discount: q.discount,
    total: q.total,
    is_final: q.is_final,
    total_kits: q.total_kits,
    shipping_price: q.shipping_price,
    shipping_option: shipping,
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
      components: l.components.map((c) => ({ field_id: c.field_id, component_id: c.component_id, size_id: c.size_id, quantity_per_kit: c.quantity_per_kit, unit_price: c.unit_price })),
    })),
  };
}

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
const realFetch = window.fetch.bind(window);
let demoNumber = 1000;

window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
  try {
    if (path === "/api/public/catalog") return json(site);
    if (path === "/api/public/quote") return json(quote(JSON.parse(String(init?.body ?? "{}"))));
    if (path === "/api/public/orders") {
      const fd = init?.body as FormData;
      const p = JSON.parse(String(fd.get("payload")));
      const q = quote({ lines: p.lines, shipping_option_id: p.form.shipping_option_id || null });
      demoNumber += 1;
      return json(
        {
          order_number: `הדגמה-${demoNumber}`,
          summary: {
            items: p.lines.map((l: { kit_type_id: string; ready_kit_id?: string }, i: number) => ({
              kit_name: site.ready_kits.find((r) => r.id === l.ready_kit_id)?.name ?? site.kit_types.find((k) => k.id === l.kit_type_id)?.name ?? "",
              quantity: q.lines[i].quantity,
              line_total: q.lines[i].line_total,
            })),
            total: q.total,
            is_final: q.is_final,
            target_date: p.form.target_date,
          },
        },
        201,
      );
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "שגיאה" }, 400);
  }
  return realFetch(input, init);
};

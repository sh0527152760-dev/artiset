"use client";

import { useEffect, useState } from "react";
import type { ImageRef, KitField, PublicComponent, PublicTag, Selections } from "@/lib/types";
import type { CartLine } from "./cart";

export type SiteCatalog = {
  components: PublicComponent[];
  tags: PublicTag[];
  component_types: { id: string; name: string }[];
  kit_types: { id: string; name: string; image: ImageRef | null; fields: KitField[]; min_quantity: number }[];
  ready_kits: { id: string; name: string; images: ImageRef[]; kit_type_id: string }[];
  settings: {
    shipping: { options: { id: string; label: string; price: number | null; requires_address: boolean }[] };
    business: { name: string; phone: string; email: string; address: string; whatsapp: string; hours: string };
    quote: { validity_days: number | null; disclaimer: string };
    pages: { terms: string };
  };
};

export type OrderQuote = {
  valid: boolean;
  subtotal: number;
  discount: number;
  total: number;
  is_final: boolean;
  total_kits: number;
  shipping_price: number | null;
  shipping_option: { id: string; label: string; requires_address: boolean } | null;
  lines: {
    quantity: number;
    min_quantity: number;
    errors: { field_id?: string; message: string }[];
    cleared: { field_id: string; message: string }[];
    special_price_applied: boolean;
    unit_price_before_discount: number;
    discount_percent: number;
    unit_price_after_discount: number;
    one_time_charges: { label: string; amount: number }[];
    line_total: number;
  }[];
};

export function useSiteCatalog() {
  const [catalog, setCatalog] = useState<SiteCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/public/catalog")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setCatalog)
      .catch(() => setError("לא ניתן לטעון את הנתונים כרגע"));
  }, []);
  return { catalog, error };
}

/** Server-side quote for all lines (the browser never decides prices). */
export function useOrderQuote(lines: CartLine[], shippingOptionId: string | null, enabled = true) {
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify({ lines, shippingOptionId });
  useEffect(() => {
    if (!enabled || !lines.length) {
      setQuote(null);
      return;
    }
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/public/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: lines.map((l) => ({ kit_type_id: l.kit_type_id, ready_kit_id: l.ready_kit_id, selections: l.selections, quantity: Math.max(1, l.quantity || 1) })),
            shipping_option_id: shippingOptionId || null,
          }),
        });
        const d = await r.json();
        if (!live) return;
        if (!r.ok) throw new Error(d?.error ?? "שגיאה בחישוב");
        setQuote(d);
        setError(null);
      } catch (e) {
        if (live) setError((e as Error).message);
      }
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return { quote, error };
}

/** Human summary of a line's choices (no internal purchasing attributes such as tassel base). */
export function describeLine(catalog: SiteCatalog, line: { kit_type_id: string; ready_kit_id: string | null; selections: Selections }) {
  const kt = catalog.kit_types.find((k) => k.id === line.kit_type_id);
  const rk = line.ready_kit_id ? catalog.ready_kits.find((r) => r.id === line.ready_kit_id) : null;
  const comps = new Map(catalog.components.map((c) => [c.id, c]));
  const colorName = new Map(catalog.tags.map((t) => [t.id, t.name]));
  const parts: { label: string; value: string; qty: number; image: ImageRef | null }[] = [];
  for (const f of kt?.fields ?? []) {
    const v = line.selections[f.id];
    if (!v) continue;
    if (v.kind === "component") {
      const c = comps.get(v.component_id);
      const size = c?.sizes.find((s) => s.id === v.size_id);
      const name = (c?.color_tag_id && colorName.get(c.color_tag_id)) || c?.name || "";
      parts.push({ label: f.label, value: name + (size ? ` · ${size.label}` : ""), qty: f.quantity, image: c?.image ?? null });
    } else if (v.kind === "text") parts.push({ label: f.label, value: v.value, qty: 1, image: null });
    else if (v.kind === "choice") parts.push({ label: f.label, value: f.options?.find((o) => o.id === v.option_id)?.label ?? "", qty: 1, image: null });
    else if (v.kind === "file") parts.push({ label: f.label, value: "קובץ יישלח בהמשך", qty: 1, image: null });
    else if (v.kind === "personalization") {
      const value =
        v.mode === "pool" ? comps.get(v.component_id ?? "")?.text || comps.get(v.component_id ?? "")?.name || "" : v.mode === "custom" ? v.text ?? "" : "קובץ יישלח בהמשך";
      parts.push({ label: f.label, value, qty: 1, image: null });
    }
  }
  return {
    name: rk?.name ?? kt?.name ?? "ערכה",
    typeName: kt?.name ?? "",
    image: rk?.images[0] ?? kt?.image ?? null,
    parts,
  };
}

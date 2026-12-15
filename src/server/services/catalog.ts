import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { componentTypes, components, kitTypes, readyKits, settings, tags } from "@/db/schema";
import type { ResolverComponent } from "@/lib/builder/resolve";
import { cheapestSelections, priceLine, DEFAULT_PRICING_SETTINGS, type PricingSettings } from "@/lib/pricing/pricing";
import type { PublicComponent, PublicTag } from "@/lib/types";
import { PUBLIC_SETTING_KEYS, settingDefaults, type SettingKey } from "@/lib/settings";

export type CatalogComponent = ResolverComponent & {
  description: string | null;
  image: PublicComponent["image"];
  text: string | null;
  tag_ids: string[];
  sort_order: number;
};

/**
 * All components as resolver input, ordered by pool + sort order.
 * Color-pool items get their display name from the central color tag.
 * `internal` keeps cost and base colors (server/admin only).
 */
export async function loadComponents(db: DB = getDb(), opts: { internal?: boolean } = {}) {
  const rows = await db
    .select({ c: components, color_name: tags.name })
    .from(components)
    .leftJoin(tags, eq(tags.id, components.color_tag_id))
    .orderBy(asc(components.type_id), asc(components.sort_order), asc(components.created_at));
  const map = new Map<string, CatalogComponent>();
  for (const { c, color_name } of rows) {
    const base: CatalogComponent = {
      id: c.id,
      type_id: c.type_id,
      name: c.name ?? color_name ?? "",
      description: c.description,
      image: c.image ?? null,
      price: c.price,
      text: c.text,
      tag_ids: c.tag_ids,
      color_tag_id: c.color_tag_id,
      is_available: c.is_available,
      is_hidden: c.is_hidden,
      sort_order: c.sort_order,
      sizes: c.sizes.map((s) =>
        opts.internal
          ? s
          : { id: s.id, label: s.label, price: s.price, is_available: s.is_available },
      ),
    };
    if (opts.internal) {
      base.cost = c.cost;
      base.base_color_ids = c.base_color_ids;
    }
    map.set(c.id, base);
  }
  return map;
}

export async function getSetting<K extends SettingKey>(key: K, db: DB = getDb()) {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  return (row?.value ?? settingDefaults[key]) as (typeof settingDefaults)[K];
}

/**
 * Public catalog payload for the builder. Only published/active data and
 * whitelisted fields: no cost, no source files, no hidden items, no base colors.
 */
export async function publicCatalog(db: DB = getDb(), opts: { admin?: boolean } = {}) {
  const admin = !!opts.admin;
  const [types, kts, rks, tagRows, comps, settingRows] = await Promise.all([
    db.select().from(componentTypes).where(admin ? undefined : eq(componentTypes.is_active, true)).orderBy(asc(componentTypes.sort_order)),
    db.select().from(kitTypes).where(admin ? undefined : eq(kitTypes.is_active, true)).orderBy(asc(kitTypes.sort_order)),
    db.select().from(readyKits).where(admin ? undefined : eq(readyKits.is_active, true)).orderBy(asc(readyKits.sort_order)),
    db.select().from(tags).orderBy(asc(tags.group), asc(tags.sort_order)),
    loadComponents(db),
    db.select().from(settings).where(inArray(settings.key, PUBLIC_SETTING_KEYS)),
  ]);
  const activeTypes = new Set(types.map((t) => t.id));
  const pricing = (settingRows.find((r) => r.key === "pricing")?.value as PricingSettings | undefined) ?? DEFAULT_PRICING_SETTINGS;
  const internalComps = await loadComponents(db, { internal: true });
  const priceAt = (kt: (typeof kts)[number], selections: import("@/lib/types").Selections, rk?: (typeof rks)[number]) => {
    const q = priceLine(
      { kitType: kt, selections, quantity: kt.min_quantity, readyKit: rk ? { id: rk.id, selections: rk.selections, special_price: rk.special_price } : null },
      internalComps,
      pricing,
      { internal: true },
    );
    return { price_from: q.errors.length ? null : q.unit_price_after_discount, price_quantity: kt.min_quantity, orderable: q.errors.length === 0 };
  };
  const publicComponents: PublicComponent[] = [...comps.values()]
    .filter((c) => !c.is_hidden && activeTypes.has(c.type_id))
    .map((c) => ({
      id: c.id,
      type_id: c.type_id,
      name: c.name,
      description: c.description,
      image: c.image,
      price: c.price,
      text: c.text,
      tag_ids: c.tag_ids,
      color_tag_id: c.color_tag_id,
      sizes: c.sizes.map((s) => ({ id: s.id, label: s.label, price: s.price, is_available: s.is_available })),
      is_available: c.is_available,
      sort_order: c.sort_order,
    }));
  const settingsOut: Record<string, unknown> = {};
  for (const k of PUBLIC_SETTING_KEYS) settingsOut[k] = settingRows.find((r) => r.key === k)?.value ?? settingDefaults[k];
  return {
    component_types: types.map((t) => ({
      id: t.id,
      name: t.name,
      selection_label: t.selection_label,
      display_type: t.display_type,
      sort_order: t.sort_order,
    })),
    components: publicComponents,
    tags: tagRows.map((t): PublicTag => ({ id: t.id, name: t.name, group: t.group, sort_order: t.sort_order })),
    kit_types: kts.map((k) => ({
      id: k.id,
      name: k.name,
      description: k.description,
      image: k.image,
      // strip internal base color settings from the public field definitions
      fields: admin ? k.fields : k.fields.map((f) => ({ ...f, base_color_from_field_id: null, default_base_color_id: null })),
      is_active: k.is_active,
      base_price: k.base_price,
      min_quantity: k.min_quantity,
      duration: k.duration,
      instructions: k.instructions,
      video: k.video,
      sort_order: k.sort_order,
      ...priceAt(k, cheapestSelections(k, internalComps)),
    })),
    ready_kits: rks.map((r) => ({
      id: r.id,
      kit_type_id: r.kit_type_id,
      name: r.name,
      description: r.description,
      images: r.images,
      video: r.video,
      selections: r.selections,
      tag_ids: r.tag_ids,
      special_price: r.special_price,
      featured: r.featured,
      sort_order: r.sort_order,
      ...(() => {
        const kt = kts.find((k) => k.id === r.kit_type_id);
        return kt ? priceAt(kt, r.selections, r) : { price_from: null, price_quantity: 0, orderable: false };
      })(),
    })),
    settings: settingsOut,
  };
}

export type PublicCatalog = Awaited<ReturnType<typeof publicCatalog>>;

export async function activeKitType(id: string, db: DB = getDb()) {
  const [k] = await db.select().from(kitTypes).where(and(eq(kitTypes.id, id), eq(kitTypes.is_active, true)));
  return k ?? null;
}

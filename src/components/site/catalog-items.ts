import type { Site } from "@/server/services/site";
import type { CatalogItem } from "./CatalogGrid";

/** Ready kits first, then a "build your own" card per kit type. */
export function catalogItems(site: Site): CatalogItem[] {
  const ready: CatalogItem[] = site.ready_kits.map((r) => ({
    kind: "ready",
    id: r.id,
    kit_type_id: r.kit_type_id,
    name: r.name,
    description: r.description,
    image: r.images[0] ?? null,
    tag_ids: r.tag_ids,
    price_from: r.price_from,
    price_quantity: r.price_quantity,
    orderable: r.orderable,
  }));
  const custom: CatalogItem[] = site.kit_types.map((k) => ({
    kind: "custom",
    id: k.id,
    kit_type_id: k.id,
    name: k.name,
    description: k.description,
    image: k.image,
    tag_ids: [],
    price_from: k.price_from,
    price_quantity: k.price_quantity,
    orderable: k.orderable,
  }));
  return [...ready, ...custom];
}

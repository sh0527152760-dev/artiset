import type { Metadata } from "next";
import { getSite } from "@/server/services/site";
import { CatalogGrid } from "@/components/site/CatalogGrid";
import { catalogItems } from "@/components/site/catalog-items";

export const metadata: Metadata = { title: "קטלוג | ARTISET" };

export default async function CatalogPage() {
  const site = await getSite();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-brand mb-6 text-4xl">קטלוג ערכות</h1>
      <CatalogGrid items={catalogItems(site)} kitTypes={site.kit_types} tags={site.tags} />
    </div>
  );
}

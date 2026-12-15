import type { Metadata } from "next";
import { getSite } from "@/server/services/site";
import { CatalogGrid } from "@/components/site/CatalogGrid";
import { catalogItems } from "@/components/site/catalog-items";
import { PageBand } from "@/components/site/PageBand";

export const metadata: Metadata = { title: "קטלוג | ARTISET" };

export default async function CatalogPage() {
  const site = await getSite();
  return (
    <>
      <PageBand title="קטלוג ערכות">ערכות מוכנות שאפשר להזמין כמו שהן או להתאים, וסוגי יצירה להרכבה אישית.</PageBand>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <CatalogGrid items={catalogItems(site)} kitTypes={site.kit_types} tags={site.tags} />
      </div>
    </>
  );
}

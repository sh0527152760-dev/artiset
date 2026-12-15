import { PageBand } from "@/components/site/PageBand";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSite } from "@/server/services/site";
import type { SettingValue } from "@/lib/settings";

export const metadata: Metadata = { title: "שאלות נפוצות | ARTISET" };

export default async function FaqPage() {
  const { faq } = (await getSite()).settings.pages as SettingValue<"pages">;
  if (!faq.length) notFound();
  return (
    <>
      <PageBand title="שאלות נפוצות" />
      <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="space-y-3">
        {faq.map((f, i) => (
          <details key={i} className="frame-thin bg-white p-4">
            <summary className="cursor-pointer font-semibold">{f.q}</summary>
            <p className="mt-2 whitespace-pre-line text-neutral-700">{f.a}</p>
          </details>
        ))}
      </div>
    </div>
    </>
  );
}

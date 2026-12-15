import { PageBand } from "@/components/site/PageBand";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSite } from "@/server/services/site";
import { SiteImage } from "@/components/site/media";

export const metadata: Metadata = { title: "מדריכים | ARTISET" };

/** §5.8 guides come from kit types (instructions, duration, video). */
export default async function GuidesPage() {
  const kts = (await getSite()).kit_types.filter((k) => k.instructions || k.video);
  if (!kts.length) notFound();
  return (
    <>
      <PageBand title="מדריכים" />
      <div className="mx-auto max-w-4xl px-4 py-10">
      <ul className="space-y-6">
        {kts.map((k) => (
          <li key={k.id} id={k.id} className="frame grid gap-4 bg-white sm:grid-cols-[12rem_1fr]">
            <SiteImage image={k.image} alt={k.name} className="aspect-square w-full border-b-2 border-brand-ink sm:border-b-0 sm:border-l-2" />
            <div className="p-5">
              <h2 className="font-brand text-2xl">{k.name}</h2>
              {k.duration && <p className="text-sm text-neutral-600">משך פעילות: {k.duration}</p>}
              {k.instructions && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{k.instructions}</p>}
              <div className="mt-3 flex gap-4 text-sm">
                {k.video && (
                  <a href={k.video} target="_blank" rel="noopener noreferrer" className="underline">
                    סרטון הדרכה
                  </a>
                )}
                <Link href={`/builder?kit=${k.id}`} className="underline">
                  להרכבת ערכה
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
    </>
  );
}

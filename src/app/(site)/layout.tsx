import Image from "next/image";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { getSite } from "@/server/services/site";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const site = await getSite();
  const pages = site.settings.pages as { about: string; faq: unknown[]; terms: string; privacy: string; shipping_policy: string; accessibility: string };
  const biz = site.settings.business as { name: string; phone: string; email: string; address: string; whatsapp: string; hours: string };
  const hasGuides = site.kit_types.some((k) => k.instructions || k.video);

  const nav = [
    { href: "/catalog", label: "ערכות מוכנות" },
    { href: "/builder", label: "הרכבה אישית" },
    ...(hasGuides ? [{ href: "/guides", label: "מדריכים" }] : []),
    ...(pages.about ? [{ href: "/about", label: "אודות" }] : []),
    ...(pages.faq.length ? [{ href: "/faq", label: "שאלות נפוצות" }] : []),
    { href: "/contact", label: "צור קשר" },
  ];
  const legal = [
    pages.terms && { href: "/terms", label: "תקנון" },
    pages.privacy && { href: "/privacy", label: "מדיניות פרטיות" },
    pages.shipping_policy && { href: "/shipping", label: "משלוחים וביטולים" },
    pages.accessibility && { href: "/accessibility", label: "הצהרת נגישות" },
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <div className="flex min-h-screen flex-col bg-white text-brand-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:right-2 focus:top-2 focus:z-50 focus:bg-white focus:p-2">
        דילוג לתוכן
      </a>
      <SiteHeader links={nav} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="no-print mt-16 border-t-2 border-brand-ink bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
          <div>
            <Image src="/brand/logo.svg" alt="ARTISET ארטיסט" width={150} height={48} />
            <p className="mt-3 text-sm text-neutral-600">ערכות יצירה לבתי ספר, קבוצות ומוסדות</p>
          </div>
          <div className="text-sm">
            <h2 className="font-brand mb-2 text-lg">ניווט</h2>
            <ul className="space-y-1">
              {nav.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
              {legal.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="text-sm">
            <h2 className="font-brand mb-2 text-lg">יצירת קשר</h2>
            <ul className="space-y-1 text-neutral-700">
              {biz.phone && (
                <li>
                  טלפון: <a href={`tel:${biz.phone}`} dir="ltr" className="hover:underline">{biz.phone}</a>
                </li>
              )}
              {biz.email && (
                <li>
                  מייל: <a href={`mailto:${biz.email}`} className="hover:underline">{biz.email}</a>
                </li>
              )}
              {biz.address && <li>{biz.address}</li>}
              {biz.hours && <li>{biz.hours}</li>}
              {!biz.phone && !biz.email && <li className="text-neutral-400">פרטי הקשר יתווספו בקרוב</li>}
            </ul>
          </div>
        </div>
        <p className="border-t py-3 text-center text-xs text-neutral-500">© {new Date().getFullYear()} {biz.name || "ARTISET"}</p>
      </footer>
    </div>
  );
}

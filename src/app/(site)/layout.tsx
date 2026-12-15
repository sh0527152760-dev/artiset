import Image from "next/image";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Sparkle, Wave } from "@/components/site/deco";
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
    <div className="site flex min-h-screen flex-col text-brand-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:right-2 focus:top-2 focus:z-50 focus:bg-white focus:p-2">
        דילוג לתוכן
      </a>
      <SiteHeader links={nav} />
      <main id="main" className="flex-1 pb-16 has-[>section:last-child.band-glow]:pb-0">
        {children}
      </main>
      <Wave color="var(--ink-deep)" className="no-print -mb-px" />
      <footer className="no-print band-glow relative overflow-hidden">
        <span aria-hidden className="blob -bottom-24 -left-24 h-72 w-72 bg-[var(--pop)] opacity-40" />
        <Sparkle className="left-[30%] top-10 h-6 w-6 text-[var(--teal)]" />
        <span aria-hidden className="blob -right-24 -top-24 h-64 w-64 bg-[var(--teal)] opacity-25" />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3">
          <div>
            <span className="inline-block rounded-xl bg-white p-1.5 transition duration-300 hover:-rotate-3 hover:scale-105">
              <Image src="/brand/logo-framed.png" alt="ARTISET ארטיסט" width={150} height={48} />
            </span>
            <p className="mt-3 text-sm text-white/75">ערכות יצירה לבתי ספר, קבוצות ומוסדות</p>
          </div>
          <div className="text-sm">
            <h2 className="font-brand mb-3 text-2xl text-[var(--peach)]">ניווט</h2>
            <ul className="space-y-1.5">
              {nav.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="link-u">
                    {l.label}
                  </Link>
                </li>
              ))}
              {legal.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="link-u">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="text-sm">
            <h2 className="font-brand mb-3 text-2xl text-[var(--teal)]">יצירת קשר</h2>
            <ul className="space-y-1 text-white/85">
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
              {!biz.phone && !biz.email && <li className="text-white/50">פרטי הקשר יתווספו בקרוב</li>}
            </ul>
          </div>
        </div>
        <p className="relative border-t border-white/15 py-4 text-center text-xs text-white/60">© {new Date().getFullYear()} {biz.name || "ARTISET"}</p>
      </footer>
    </div>
  );
}

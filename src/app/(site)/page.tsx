import Link from "next/link";
import { getSite } from "@/server/services/site";
import { CatalogGrid } from "@/components/site/CatalogGrid";
import { catalogItems } from "@/components/site/catalog-items";
import { SiteImage } from "@/components/site/media";
import type { SettingValue } from "@/lib/settings";

/** §5.1 home page. Every section can be hidden in the admin; empty content is not rendered. */
export default async function Home() {
  const site = await getSite();
  const c = site.settings.content as SettingValue<"content">;
  const items = catalogItems(site);
  const featured = site.ready_kits.filter((r) => r.featured);
  const strip = (featured.length ? featured : site.ready_kits).slice(0, 8);

  return (
    <>
      {c.hero.visible && (
        <section className="mx-auto max-w-6xl px-4 pt-8">
          <div className="frame grid overflow-hidden bg-white md:grid-cols-2">
            <div className="flex flex-col justify-center gap-5 p-8 md:p-12">
              {c.hero.title && <h1 className="font-brand text-4xl leading-tight md:text-5xl">{c.hero.title}</h1>}
              {c.hero.subtitle && <p className="text-lg text-neutral-600">{c.hero.subtitle}</p>}
              <div className="flex flex-wrap gap-3">
                <Link href="/builder" className="bg-brand-ink px-6 py-3 text-white hover:bg-black">
                  {c.hero.cta_label || "להרכבת ערכה"}
                </Link>
                <Link href="/catalog" className="frame px-6 py-3 hover:bg-brand-pink/40">
                  לקטלוג
                </Link>
              </div>
            </div>
            <div className="min-h-64 border-t-2 border-brand-ink md:border-r-2 md:border-t-0">
              {c.hero.video_url ? (
                <video className="h-full w-full object-cover" src={c.hero.video_url} autoPlay muted loop playsInline aria-label="סרטון פתיחה" />
              ) : (
                <SiteImage image={c.hero.image} alt="ערכות יצירה" thumb={false} label="סרטון או תמונת פתיחה יתווספו בקרוב" className="h-full min-h-64 w-full" priority />
              )}
            </div>
          </div>
        </section>
      )}

      {c.examples_strip.visible && strip.length > 0 && (
        <section className="mx-auto mt-10 max-w-6xl px-4" aria-label="דוגמאות">
          {c.examples_strip.title && <h2 className="font-brand mb-3 text-2xl">{c.examples_strip.title}</h2>}
          <ul className="flex snap-x gap-4 overflow-x-auto pb-2">
            {strip.map((r) => (
              <li key={r.id} className="snap-start">
                <Link href={`/kit/${r.id}`} className="frame block w-44 bg-white">
                  <SiteImage image={r.images[0]} alt={r.name} className="aspect-square w-full" label="תמונה בקרוב" />
                  <span className="block truncate border-t-2 border-brand-ink px-2 py-1 text-sm">{r.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {c.choice_buttons.visible && (
        <section className="mx-auto mt-10 grid max-w-6xl gap-4 px-4 sm:grid-cols-2">
          <Link href="/catalog" className="frame group flex items-center justify-between bg-brand-pink/40 p-8 hover:bg-brand-pink">
            <span>
              <span className="font-brand block text-3xl">ערכות מוכנות</span>
              <span className="text-sm text-neutral-700">בוחרים ערכה ומזמינים, או מתאימים אותה</span>
            </span>
            <span aria-hidden className="text-3xl transition group-hover:-translate-x-1">←</span>
          </Link>
          <Link href="/builder" className="frame group flex items-center justify-between bg-white p-8 hover:bg-neutral-50">
            <span>
              <span className="font-brand block text-3xl">הרכבה אישית</span>
              <span className="text-sm text-neutral-700">בונים ערכה משלכם, רכיב אחרי רכיב</span>
            </span>
            <span aria-hidden className="text-3xl transition group-hover:-translate-x-1">←</span>
          </Link>
        </section>
      )}

      {c.idea.visible && (c.idea.title || c.idea.text) && (
        <section className="mx-auto mt-14 grid max-w-6xl items-center gap-8 px-4 md:grid-cols-2">
          <div>
            {c.idea.title && <h2 className="font-brand mb-3 text-3xl">{c.idea.title}</h2>}
            {c.idea.text && <p className="whitespace-pre-line leading-relaxed text-neutral-700">{c.idea.text}</p>}
          </div>
          <SiteImage image={c.idea.image} alt={c.idea.title} thumb={false} className="frame aspect-[4/3] w-full" />
        </section>
      )}

      {c.banner.visible && c.banner.text && (
        <section className="mx-auto mt-14 max-w-6xl px-4">
          <div className="frame bg-brand-ink p-6 text-center text-lg text-white">
            {c.banner.link ? (
              <Link href={c.banner.link} className="hover:underline">
                {c.banner.text}
              </Link>
            ) : (
              c.banner.text
            )}
          </div>
        </section>
      )}

      {c.catalog.visible && (
        <section className="mx-auto mt-14 max-w-6xl px-4">
          {c.catalog.title && <h2 className="font-brand mb-4 text-3xl">{c.catalog.title}</h2>}
          <CatalogGrid items={items} kitTypes={site.kit_types} tags={site.tags} limit={6} />
        </section>
      )}

      {c.how_it_works.visible && c.how_it_works.steps.length > 0 && (
        <section className="mx-auto mt-16 max-w-6xl px-4">
          {c.how_it_works.title && <h2 className="font-brand mb-6 text-3xl">{c.how_it_works.title}</h2>}
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.how_it_works.steps.map((s, i) => (
              <li key={i} className="frame-thin bg-white p-5">
                <span className="font-brand mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-brand-pink text-xl">{i + 1}</span>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-neutral-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {c.testimonials.visible && c.testimonials.items.length > 0 && (
        <section className="mx-auto mt-16 max-w-6xl px-4">
          {c.testimonials.title && <h2 className="font-brand mb-6 text-3xl">{c.testimonials.title}</h2>}
          <ul className="grid gap-4 md:grid-cols-3">
            {c.testimonials.items.map((t, i) => (
              <li key={i} className="frame-thin bg-white">
                {t.image && <SiteImage image={t.image} alt={t.author} className="aspect-video w-full" />}
                <blockquote className="p-5">
                  <p className="text-neutral-700">“{t.text}”</p>
                  {t.author && <footer className="mt-2 text-sm font-semibold">{t.author}</footer>}
                </blockquote>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

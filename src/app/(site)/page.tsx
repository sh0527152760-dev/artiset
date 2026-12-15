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
  const marqueeWords = ["ARTISET", ...site.kit_types.map((k) => k.name), "ערכות מוכנות", "הרכבה אישית"];

  return (
    <>
      {c.hero.visible && (
        <section className="band-ink dots-light relative overflow-hidden">
          <span aria-hidden className="shape shape-circle float-slow -right-16 -top-16 h-56 w-56 opacity-90" />
          <span aria-hidden className="shape shape-ring float bottom-10 right-[45%] h-16 w-16 text-[var(--pink)]" />
          <span aria-hidden className="shape shape-square float left-8 top-10 h-10 w-10 text-white/40" style={{ ["--r" as string]: "12deg" }} />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
            <div className="flex flex-col gap-6">
              {c.hero.title && (
                <h1 className="font-brand rise text-5xl leading-[1.05] md:text-7xl">
                  <span className="bg-[linear-gradient(transparent_70%,rgba(231,154,174,0.75)_70%)] [box-decoration-break:clone]">{c.hero.title}</span>
                </h1>
              )}
              {c.hero.subtitle && <p className="rise rise-2 max-w-lg text-lg text-white/80">{c.hero.subtitle}</p>}
              <div className="rise rise-3 flex flex-wrap gap-4">
                <Link href="/builder" className="btn btn-pink text-lg">
                  {c.hero.cta_label || "להרכבת ערכה"}
                </Link>
                <Link href="/catalog" className="btn btn-ghost text-lg">
                  לקטלוג
                </Link>
              </div>
            </div>
            <div className="rise rise-4 relative">
              <div className="frame-offset relative z-10 -rotate-2 bg-white transition duration-500 hover:rotate-0">
                {c.hero.video_url ? (
                  <video className="aspect-[4/3] w-full object-cover" src={c.hero.video_url} autoPlay muted loop playsInline aria-label="סרטון פתיחה" />
                ) : (
                  <SiteImage image={c.hero.image} alt="ערכות יצירה" thumb={false} label="סרטון או תמונת פתיחה יתווספו בקרוב" className="aspect-[4/3] w-full" priority />
                )}
              </div>
              <span aria-hidden className="shape shape-circle float -bottom-6 -left-6 z-20 h-20 w-20 border-2 border-[var(--ink)]" />
            </div>
          </div>
        </section>
      )}

      <div className="band-pink overflow-hidden border-y-2 border-brand-ink py-3" aria-hidden>
        <div className="marquee">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center">
              {[...marqueeWords, ...marqueeWords].map((w, i) => (
                <span key={i} className="font-brand flex items-center gap-6 px-6 text-2xl whitespace-nowrap">
                  {w}
                  <span className="text-base">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {c.examples_strip.visible && strip.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-14" aria-label="דוגמאות">
          {c.examples_strip.title && <h2 className="font-brand mb-5 text-4xl">{c.examples_strip.title}</h2>}
          <ul className="flex snap-x gap-5 overflow-x-auto px-1 pb-4 pt-1">
            {strip.map((r, i) => (
              <li key={r.id} className="snap-start">
                <Link href={`/kit/${r.id}`} className={`card-pop group frame block w-48 bg-white ${i % 2 ? "rotate-1" : "-rotate-1"} hover:rotate-0`}>
                  <div className="zoom">
                    <SiteImage image={r.images[0]} alt={r.name} className="aspect-square w-full" label="תמונה בקרוב" />
                  </div>
                  <span className="block truncate border-t-2 border-brand-ink bg-white px-3 py-2 text-sm font-medium">{r.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {c.choice_buttons.visible && (
        <section className="mx-auto grid max-w-6xl gap-6 px-4 pt-14 md:grid-cols-2">
          <Link href="/catalog" className="card-pop group hover-wiggle band-pink frame relative flex min-h-56 flex-col justify-between overflow-hidden p-8">
            <span aria-hidden className="shape shape-ring wiggle-target -left-8 -top-8 h-32 w-32 text-[var(--ink)] opacity-30" />
            <span className="font-brand text-5xl">ערכות מוכנות</span>
            <span className="flex items-end justify-between gap-4">
              <span className="max-w-xs text-base">בוחרים ערכה ומזמינים, או מתאימים אותה</span>
              <span aria-hidden className="arrow-move flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-ink text-2xl text-white">
                ←
              </span>
            </span>
          </Link>
          <Link href="/builder" className="card-pop group hover-wiggle band-ink frame relative flex min-h-56 flex-col justify-between overflow-hidden p-8">
            <span aria-hidden className="shape shape-circle wiggle-target -bottom-10 -left-10 h-36 w-36 opacity-80" />
            <span className="font-brand relative text-5xl">הרכבה אישית</span>
            <span className="relative flex items-end justify-between gap-4">
              <span className="max-w-xs text-base text-white/85">בונים ערכה משלכם, רכיב אחרי רכיב</span>
              <span aria-hidden className="arrow-move flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--pink)] text-2xl text-brand-ink">
                ←
              </span>
            </span>
          </Link>
        </section>
      )}

      {c.idea.visible && (c.idea.title || c.idea.text) && (
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-16 md:grid-cols-2">
          <div>
            {c.idea.title && <h2 className="font-brand mb-4 text-4xl">{c.idea.title}</h2>}
            {c.idea.text && <p className="whitespace-pre-line text-lg leading-relaxed text-neutral-700">{c.idea.text}</p>}
          </div>
          <div className="frame-offset rotate-1 transition duration-500 hover:rotate-0">
            <SiteImage image={c.idea.image} alt={c.idea.title} thumb={false} className="aspect-[4/3] w-full" />
          </div>
        </section>
      )}

      {c.banner.visible && c.banner.text && (
        <section className="mx-auto max-w-6xl px-4 pt-16">
          <div className="band-ink frame relative overflow-hidden p-8 text-center text-2xl">
            <span aria-hidden className="shape shape-circle float -right-6 -top-6 h-20 w-20" />
            {c.banner.link ? (
              <Link href={c.banner.link} className="link-u relative">
                {c.banner.text}
              </Link>
            ) : (
              <span className="relative">{c.banner.text}</span>
            )}
          </div>
        </section>
      )}

      {c.catalog.visible && (
        <section className="band-soft dots-ink mt-16 border-y-2 border-brand-ink py-16">
          <div className="mx-auto max-w-6xl px-4">
            {c.catalog.title && (
              <h2 className="font-brand mb-8 text-5xl">
                <span className="bg-[linear-gradient(transparent_65%,var(--pink)_65%)]">{c.catalog.title}</span>
              </h2>
            )}
            <CatalogGrid items={items} kitTypes={site.kit_types} tags={site.tags} limit={6} />
          </div>
        </section>
      )}

      {c.how_it_works.visible && c.how_it_works.steps.length > 0 && (
        <section className="band-ink dots-light relative overflow-hidden py-16">
          <span aria-hidden className="shape shape-ring float-slow -left-10 bottom-6 h-40 w-40 text-[var(--pink)] opacity-60" />
          <div className="relative mx-auto max-w-6xl px-4">
            {c.how_it_works.title && <h2 className="font-brand mb-10 text-5xl">{c.how_it_works.title}</h2>}
            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {c.how_it_works.steps.map((s, i) => (
                <li key={i} className="group card-pop border-2 border-white/80 bg-[var(--ink-deep)] p-6">
                  <span className="font-brand mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--pink)] text-3xl text-brand-ink transition duration-300 group-hover:rotate-12 group-hover:scale-110">
                    {i + 1}
                  </span>
                  <h3 className="font-brand text-2xl">{s.title}</h3>
                  <p className="mt-1 text-white/75">{s.text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10 flex flex-wrap gap-4">
              <Link href="/builder" className="btn btn-pink">
                מתחילים להרכיב
              </Link>
              <Link href="/catalog" className="btn btn-ghost">
                לערכות המוכנות
              </Link>
            </div>
          </div>
        </section>
      )}

      {c.testimonials.visible && c.testimonials.items.length > 0 && (
        <section className="band-pink py-16">
          <div className="mx-auto max-w-6xl px-4">
            {c.testimonials.title && <h2 className="font-brand mb-8 text-5xl">{c.testimonials.title}</h2>}
            <ul className="grid gap-6 md:grid-cols-3">
              {c.testimonials.items.map((t, i) => (
                <li key={i} className="card-pop frame bg-white">
                  {t.image && <SiteImage image={t.image} alt={t.author} className="aspect-video w-full" />}
                  <blockquote className="p-6">
                    <p className="text-lg text-neutral-700">“{t.text}”</p>
                    {t.author && <footer className="font-brand mt-3 text-xl">{t.author}</footer>}
                  </blockquote>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

import Link from "next/link";
import { getSite } from "@/server/services/site";
import { CatalogGrid } from "@/components/site/CatalogGrid";
import { catalogItems } from "@/components/site/catalog-items";
import { SiteImage } from "@/components/site/media";
import { Sparkle, SpinBadge, Squiggle, Wave } from "@/components/site/deco";
import type { SettingValue } from "@/lib/settings";

/** §5.1 home page. Every section can be hidden in the admin; empty content is not rendered. */
export default async function Home() {
  const site = await getSite();
  const c = site.settings.content as SettingValue<"content">;
  const items = catalogItems(site);
  const featured = site.ready_kits.filter((r) => r.featured);
  const strip = (featured.length ? featured : site.ready_kits).slice(0, 8);
  const marqueeWords = ["ARTISET", ...site.kit_types.map((k) => k.name), "ערכות מוכנות", "הרכבה אישית"];
  const ribbonWords = ["לבתי ספר", "לקבוצות", "למוסדות", "לימי הולדת וחגים", "בוחרים", "מרכיבים", "יוצרים"];

  return (
    <>
      {c.hero.visible && (
        <section className="band-glow relative overflow-hidden">
          <span aria-hidden className="blob -right-24 -top-24 h-96 w-96 bg-[var(--pop)]" />
          <span aria-hidden className="blob bottom-[-8rem] left-[20%] h-80 w-80 bg-[var(--teal)] opacity-40" style={{ animationDelay: "-6s" }} />
          <span aria-hidden className="blob left-[-6rem] top-10 h-64 w-64 bg-[var(--peach)] opacity-30" style={{ animationDelay: "-3s" }} />
          <Sparkle className="right-[8%] top-10 h-8 w-8 text-[var(--pink)]" />
          <Sparkle className="right-[46%] top-16 h-5 w-5 text-[var(--peach)]" style={{ animationDelay: "-1.2s" }} />
          <Sparkle className="bottom-14 right-[38%] h-10 w-10 text-[var(--pop)]" style={{ animationDelay: "-2.1s" }} />
          <Sparkle className="left-[6%] top-[18%] h-6 w-6 text-[var(--teal)]" style={{ animationDelay: "-0.6s" }} />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-24 pt-14 md:grid-cols-[1.1fr_1fr] md:pb-32 md:pt-20">
            <div className="flex flex-col gap-7">
              <span className="rise chip chip-teal w-fit -rotate-2 text-sm">✦ ערכות יצירה בהתאמה אישית</span>
              {c.hero.title && (
                <h1 className="font-brand rise rise-2 text-5xl leading-[1.05] md:text-7xl">
                  <span className="text-shine">{c.hero.title}</span>
                  <Squiggle className="mt-2 block h-4 w-56 text-[var(--pop)] md:h-5 md:w-80" />
                </h1>
              )}
              {c.hero.subtitle && <p className="rise rise-3 max-w-lg text-lg text-white/80">{c.hero.subtitle}</p>}
              <div className="rise rise-3 flex flex-wrap gap-4">
                <Link href="/builder" className="btn btn-pink px-8 py-4 text-lg">
                  {c.hero.cta_label || "להרכבת ערכה"} ✦
                </Link>
                <Link href="/catalog" className="btn btn-ghost px-8 py-4 text-lg">
                  לקטלוג
                </Link>
              </div>
            </div>
            <div className="rise rise-4 relative mx-auto w-full max-w-md md:max-w-none">
              <div className="polaroid z-10 -rotate-3">
                <span aria-hidden className="tape -top-3 right-8 rotate-6" />
                <span aria-hidden className="tape -bottom-2 left-6 -rotate-6" />
                <div className="media">
                  {c.hero.video_url ? (
                    <video className="aspect-[4/3] w-full object-cover" src={c.hero.video_url} autoPlay muted loop playsInline aria-label="סרטון פתיחה" />
                  ) : (
                    <SiteImage image={c.hero.image} alt="ערכות יצירה" thumb={false} label="סרטון או תמונת פתיחה יתווספו בקרוב" className="aspect-[4/3] w-full" priority />
                  )}
                </div>
              </div>
              <SpinBadge text="ערכות יצירה ✦ לבתי ספר ✦ לקבוצות ✦ למוסדות ✦ " className="-left-6 -top-10 z-20 h-28 w-28 text-[var(--peach)] md:-left-10 md:h-32 md:w-32" />
              <span className="chip float absolute -bottom-6 -right-3 z-20 rotate-3 bg-[var(--peach)] text-sm" style={{ ["--r" as string]: "3deg" }}>
                מחיר מתעדכן בזמן אמת
              </span>
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0">
            <Wave color="var(--cream)" />
          </div>
        </section>
      )}

      <div className="relative z-10 -mt-4 mb-6" aria-hidden>
        <div className="ribbon band-pink -rotate-2 shadow-[0_10px_30px_-10px_rgba(240,82,127,0.6)]">
          <div className="marquee">
            {[0, 1].map((k) => (
              <div key={k} className="flex shrink-0 items-center">
                {[...marqueeWords, ...marqueeWords].map((w, i) => (
                  <span key={i} className="font-brand flex items-center gap-6 px-6 text-2xl whitespace-nowrap">
                    {w}
                    <span className="text-base text-[var(--pop-deep)]">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="ribbon band-ink -mt-3 rotate-1">
          <div className="marquee-rev">
            {[0, 1].map((k) => (
              <div key={k} className="flex shrink-0 items-center">
                {[...ribbonWords, ...ribbonWords].map((w, i) => (
                  <span key={i} className="flex items-center gap-6 px-6 text-lg font-semibold whitespace-nowrap text-[var(--pink)]">
                    {w}
                    <span className="text-sm text-[var(--teal)]">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {c.examples_strip.visible && strip.length > 0 && (
        <section className="reveal mx-auto max-w-6xl px-4 pt-10" aria-label="דוגמאות">
          {c.examples_strip.title && <h2 className="font-brand mb-5 text-4xl">{c.examples_strip.title}</h2>}
          <ul className="flex snap-x gap-5 overflow-x-auto px-1 pb-4 pt-1">
            {strip.map((r, i) => (
              <li key={r.id} className="snap-start">
                <Link href={`/kit/${r.id}`} className={`card-pop group frame block w-52 bg-white ${i % 2 ? "rotate-2" : "-rotate-2"} hover:rotate-0`}>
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
        <section className="reveal mx-auto grid max-w-6xl gap-7 px-4 pt-14 md:grid-cols-2">
          <Link href="/catalog" className="tilt group band-pink frame relative flex min-h-64 flex-col justify-between overflow-hidden !rounded-[2rem] p-8">
            <span aria-hidden className="blob -left-10 -top-10 h-48 w-48 bg-white opacity-60" />
            <Sparkle className="left-8 top-8 h-10 w-10 text-white" />
            <Sparkle className="bottom-24 left-24 h-6 w-6 text-[var(--ink)]" style={{ animationDelay: "-1.5s" }} />
            <span className="relative text-sm font-semibold tracking-wide">✦ מוכן, יפה ומהיר</span>
            <span className="font-brand relative text-5xl md:text-6xl">ערכות מוכנות</span>
            <span className="relative flex items-end justify-between gap-4">
              <span className="max-w-xs text-base">בוחרים ערכה ומזמינים, או מתאימים אותה</span>
              <span aria-hidden className="arrow-move flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-ink text-2xl text-white transition group-hover:scale-110">
                ←
              </span>
            </span>
          </Link>
          <Link href="/builder" className="tilt group band-glow frame relative flex min-h-64 flex-col justify-between overflow-hidden !rounded-[2rem] p-8">
            <span aria-hidden className="blob -bottom-16 -left-16 h-56 w-56 bg-[var(--pop)]" />
            <Sparkle className="left-10 top-10 h-9 w-9 text-[var(--pink)]" />
            <Sparkle className="bottom-28 left-28 h-5 w-5 text-[var(--teal)]" style={{ animationDelay: "-2s" }} />
            <span className="relative text-sm font-semibold tracking-wide text-[var(--pink)]">✦ כל רכיב לפי הטעם שלכם</span>
            <span className="font-brand text-shine relative text-5xl md:text-6xl">הרכבה אישית</span>
            <span className="relative flex items-end justify-between gap-4">
              <span className="max-w-xs text-base text-white/85">בונים ערכה משלכם, רכיב אחרי רכיב</span>
              <span aria-hidden className="arrow-move glow-num flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-2xl text-brand-ink transition group-hover:scale-110">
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
        <section className="relative mt-16">
          <Wave color="var(--pink-soft)" />
          <div className="band-soft relative overflow-hidden pb-20 pt-8">
          <span aria-hidden className="blob -left-20 top-20 h-72 w-72 bg-[var(--pink)]" />
          <span aria-hidden className="blob -right-20 bottom-10 h-64 w-64 bg-[var(--teal)] opacity-30" style={{ animationDelay: "-4s" }} />
          <span aria-hidden className="blob left-[40%] bottom-0 h-56 w-56 bg-[var(--peach)] opacity-50" style={{ animationDelay: "-8s" }} />
          <Sparkle className="left-[12%] top-10 h-8 w-8 text-[var(--teal)]" />
          <div className="reveal relative mx-auto max-w-6xl px-4">
            {c.catalog.title && (
              <h2 className="font-brand mb-8 text-5xl">
                <span className="text-shine-ink">{c.catalog.title}</span>
                <Squiggle className="mt-1 block h-3 w-40 text-[var(--pop)]" />
              </h2>
            )}
            <CatalogGrid items={items} kitTypes={site.kit_types} tags={site.tags} limit={6} />
          </div>
          </div>
        </section>
      )}

      {c.how_it_works.visible && c.how_it_works.steps.length > 0 && (
        <section className="band-glow relative overflow-hidden pb-20 pt-16">
          <span aria-hidden className="blob -left-24 bottom-0 h-80 w-80 bg-[var(--pop)] opacity-40" />
          <Sparkle className="right-[10%] top-12 h-8 w-8 text-[var(--pink)]" />
          <Sparkle className="bottom-16 left-[40%] h-5 w-5 text-[var(--peach)]" style={{ animationDelay: "-1.4s" }} />
          <div className="reveal relative mx-auto max-w-6xl px-4">
            {c.how_it_works.title && <h2 className="font-brand mb-12 text-5xl md:text-6xl"><span className="text-shine">{c.how_it_works.title}</span></h2>}
            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {c.how_it_works.steps.map((s, i) => (
                <li key={i} className="group card-pop rounded-[1.5rem] border-2 border-white/20 bg-white/5 p-6 backdrop-blur-sm hover:border-[var(--pop)]">
                  <span className={`font-brand ${["glow-num", "glow-teal", "glow-peach"][i % 3]} mb-5 flex h-16 w-16 items-center justify-center rounded-full text-3xl text-brand-ink transition duration-300 group-hover:rotate-12 group-hover:scale-110`}>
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
              <Link href="/catalog" className="btn btn-teal">
                לערכות המוכנות
              </Link>
            </div>
          </div>
        </section>
      )}

      {c.testimonials.visible && c.testimonials.items.length > 0 && (
        <section className="band-peach relative overflow-hidden py-16">
          <div className="mx-auto max-w-6xl px-4">
            {c.testimonials.title && <h2 className="reveal font-brand mb-8 text-5xl">{c.testimonials.title}</h2>}
            <ul className="grid gap-6 md:grid-cols-3">
              {c.testimonials.items.map((t, i) => (
                <li key={i} className="reveal card-pop frame bg-white">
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

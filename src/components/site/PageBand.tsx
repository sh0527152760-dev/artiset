import { Sparkle, Squiggle } from "./deco";

/** Pink title band for inner pages (v3: gradient, glow, sparkles, wavy edge). */
export function PageBand({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="relative">
      <div className="band-pink relative overflow-hidden rounded-b-[2.5rem] border-b-2 border-brand-ink">
        <span aria-hidden className="blob -left-16 -top-20 h-64 w-64 bg-[var(--peach)] opacity-80" />
        <span aria-hidden className="blob -bottom-24 right-[30%] h-56 w-56 bg-[var(--pop)] opacity-50" style={{ animationDelay: "-5s" }} />
        <Sparkle className="left-[12%] top-8 h-8 w-8 text-[var(--teal)]" />
        <Sparkle className="bottom-6 left-[35%] h-5 w-5 text-[var(--ink)]" style={{ animationDelay: "-1.6s" }} />
        <Sparkle className="right-[55%] top-6 h-4 w-4 text-[var(--peach)]" style={{ animationDelay: "-0.8s" }} />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-12">
          <h1 className="font-brand rise text-5xl md:text-6xl">
            {title}
            <Squiggle className="mt-1 block h-3.5 w-44 text-[var(--ink)]" />
          </h1>
          {children && <div className="rise rise-2 mt-3 max-w-2xl text-lg">{children}</div>}
        </div>
      </div>
    </section>
  );
}

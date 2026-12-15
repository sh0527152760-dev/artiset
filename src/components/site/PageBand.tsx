/** Pink title band for inner pages (logo concept: frame, pink, dark ink). */
export function PageBand({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="band-pink dots-ink relative overflow-hidden border-b-2 border-brand-ink">
      <span aria-hidden className="shape shape-ring float-slow -left-8 -top-10 h-36 w-36 text-[var(--ink)] opacity-25" />
      <span aria-hidden className="shape shape-circle float bottom-4 left-[30%] h-10 w-10 border-2 border-[var(--ink)] bg-white" />
      <div className="relative mx-auto max-w-6xl px-4 py-12">
        <h1 className="font-brand rise text-5xl md:text-6xl">{title}</h1>
        {children && <div className="rise rise-2 mt-3 max-w-2xl text-lg">{children}</div>}
      </div>
    </section>
  );
}

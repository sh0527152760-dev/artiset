import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSite } from "@/server/services/site";
import { Gallery } from "@/components/site/Gallery";
import { KitOrderBox } from "@/components/site/KitOrderBox";
import { uuid } from "@/lib/validation";

async function load(id: string) {
  if (!uuid.safeParse(id).success) return null;
  const site = await getSite();
  const rk = site.ready_kits.find((r) => r.id === id);
  if (!rk) return null;
  const kt = site.kit_types.find((k) => k.id === rk.kit_type_id);
  return kt ? { site, rk, kt } : null;
}

export async function generateMetadata({ params }: PageProps<"/kit/[id]">): Promise<Metadata> {
  const d = await load((await params).id);
  return { title: d ? `${d.rk.name} | ARTISET` : "ARTISET" };
}

/** §5.3 ready kit page */
export default async function KitPage({ params }: PageProps<"/kit/[id]">) {
  const d = await load((await params).id);
  if (!d) notFound();
  const { site, rk, kt } = d;
  const comps = new Map(site.components.map((c) => [c.id, c]));
  const colorName = new Map(site.tags.map((t) => [t.id, t.name]));

  const included = kt.fields.flatMap((f) => {
    const v = rk.selections[f.id];
    if (!v) return [];
    if (v.kind === "component") {
      const c = comps.get(v.component_id);
      if (!c) return [];
      const size = c.sizes.find((s) => s.id === v.size_id);
      const name = (c.color_tag_id && colorName.get(c.color_tag_id)) || c.name;
      return [{ label: f.label, value: `${name}${size ? ` · ${size.label}` : ""}`, qty: f.quantity }];
    }
    if (v.kind === "personalization" && v.mode === "pool") {
      const c = comps.get(v.component_id ?? "");
      return c ? [{ label: f.label, value: c.text || c.name, qty: f.quantity }] : [];
    }
    if (v.kind === "choice") return [{ label: f.label, value: f.options?.find((o) => o.id === v.option_id)?.label ?? "", qty: 1 }];
    return [];
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <nav aria-label="פירורי לחם" className="mb-4 text-sm text-neutral-500">
        <Link href="/catalog" className="hover:underline">
          קטלוג
        </Link>{" "}
        / {rk.name}
      </nav>
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-8">
          <Gallery images={rk.images} name={rk.name} />
          <div>
            <h1 className="font-brand text-5xl"><span className="title-mark">{rk.name}</span></h1>
            <p className="mt-1 text-sm text-neutral-500">{kt.name}</p>
            {rk.description && <p className="mt-4 whitespace-pre-line leading-relaxed text-neutral-700">{rk.description}</p>}
          </div>
          <section className="frame-thin bg-white p-5">
            <h2 className="font-brand mb-3 text-2xl">מה כלול בכל ערכה</h2>
            <ul className="divide-y text-sm">
              {included.map((x, i) => (
                <li key={i} className="flex justify-between gap-4 py-2">
                  <span className="text-neutral-500">{x.label}</span>
                  <span>
                    {x.value}
                    {x.qty > 1 && ` × ${x.qty}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-neutral-500">סמלי הצבע והתמונות להמחשה. הגוון בפועל עשוי להשתנות.</p>
          </section>
          {(kt.duration || kt.instructions || kt.video) && (
            <section className="frame-thin bg-white p-5">
              <h2 className="font-brand mb-3 text-2xl">הפעילות</h2>
              {kt.duration && <p className="text-sm">משך פעילות: {kt.duration}</p>}
              {kt.instructions && <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{kt.instructions}</p>}
              {kt.video && (
                <a href={kt.video} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm underline">
                  סרטון הדרכה
                </a>
              )}
            </section>
          )}
        </div>
        <KitOrderBox
          readyKitId={rk.id}
          kitTypeId={kt.id}
          selections={rk.selections}
          minQuantity={kt.min_quantity}
          orderable={rk.orderable}
        />
      </div>
    </div>
  );
}

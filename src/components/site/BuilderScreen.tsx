"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Builder, type BuilderCatalog, type QuoteLine } from "@/components/builder/Builder";
import { defaultSelections } from "@/lib/builder/resolve";
import type { ImageRef, Selections } from "@/lib/types";
import { useCart } from "./cart";
import { SiteImage, ils } from "./media";

type SiteKitType = BuilderCatalog["kit_types"][number] & { description: string | null; image: ImageRef | null; price_from: number | null; price_quantity: number };
type Catalog = Omit<BuilderCatalog, "kit_types"> & {
  kit_types: SiteKitType[];
  ready_kits: { id: string; kit_type_id: string; name: string; selections: Selections }[];
};

/** §5.4 customer builder: choose kit type, dynamic fields, live price, several kit lines per order. */
export function BuilderScreen() {
  const sp = useSearchParams();
  const router = useRouter();
  const { lines, ready: cartReady, upsert } = useCart();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kitTypeId, setKitTypeId] = useState<string | null>(null);
  const [readyKitId, setReadyKitId] = useState<string | null>(null);
  const [lineId, setLineId] = useState<string | null>(null);
  const [selections, setSelections] = useState<Selections>({});
  const [quantity, setQuantity] = useState(1);
  const [quote, setQuote] = useState<QuoteLine | null>(null);
  const [init, setInit] = useState(false);

  useEffect(() => {
    fetch("/api/public/catalog")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setCatalog)
      .catch(() => setError("לא ניתן לטעון את הקטלוג כרגע. נסו לרענן את הדף."));
  }, []);

  // initial state from the URL: ?kit=, ?ready=, ?line=
  useEffect(() => {
    if (!catalog || !cartReady || init) return;
    const line = sp.get("line") ? lines.find((l) => l.id === sp.get("line")) : null;
    const rk = sp.get("ready") ? catalog.ready_kits.find((r) => r.id === sp.get("ready")) : null;
    const kt = sp.get("kit") ? catalog.kit_types.find((k) => k.id === sp.get("kit")) : null;
    if (line) {
      setLineId(line.id);
      setKitTypeId(line.kit_type_id);
      setReadyKitId(line.ready_kit_id);
      setSelections(line.selections);
      setQuantity(line.quantity);
    } else if (rk) {
      const k = catalog.kit_types.find((x) => x.id === rk.kit_type_id);
      setKitTypeId(rk.kit_type_id);
      setReadyKitId(rk.id);
      setSelections(rk.selections);
      setQuantity(k?.min_quantity ?? 1);
    } else if (kt) {
      setKitTypeId(kt.id);
      setSelections(defaultSelections(kt));
      setQuantity(kt.min_quantity);
    }
    setInit(true);
  }, [catalog, cartReady, init, lines, sp]);

  const kt = useMemo(() => catalog?.kit_types.find((k) => k.id === kitTypeId), [catalog, kitTypeId]);
  const rkName = readyKitId ? catalog?.ready_kits.find((r) => r.id === readyKitId)?.name : null;

  if (error) return <p className="frame-thin p-6 text-center text-red-700">{error}</p>;
  if (!catalog || !init) return <p className="py-10 text-center text-sm text-neutral-500">טוען…</p>;

  if (!kt)
    return (
      <div>
        <h1 className="font-brand mb-2 text-4xl">הרכבה אישית</h1>
        <p className="mb-6 text-neutral-600">בחרו סוג יצירה כדי להתחיל.</p>
        {!catalog.kit_types.length ? (
          <p className="frame-thin p-8 text-center text-sm text-neutral-500">סוגי היצירה יתעדכנו בקרוב</p>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.kit_types.map((k) => (
              <li key={k.id}>
                <button
                  type="button"
                  onClick={() => {
                    setKitTypeId(k.id);
                    setSelections(defaultSelections(k));
                    setQuantity(k.min_quantity);
                    router.replace(`/builder?kit=${k.id}`, { scroll: false });
                  }}
                  className="frame block w-full bg-white text-right transition hover:shadow-[6px_6px_0_var(--color-brand-pink)]"
                >
                  <SiteImage image={k.image} alt={k.name} className="aspect-[4/3] w-full" />
                  <span className="block border-t-2 border-brand-ink p-4">
                    <span className="font-brand block text-2xl">{k.name}</span>
                    {k.description && <span className="mt-1 block text-sm text-neutral-600">{k.description}</span>}
                    {k.price_from !== null && (
                      <span className="mt-2 block text-sm">
                        החל מ־{ils(k.price_from)} ליחידה, בהזמנה של {k.price_quantity}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );

  const valid = !!quote && quote.errors.length === 0 && quantity >= kt.min_quantity;
  const save = (next: "order" | "another") => {
    const id = upsert({ id: lineId ?? undefined, kit_type_id: kt.id, ready_kit_id: readyKitId, selections, quantity });
    if (next === "order") router.push("/order");
    else {
      void id;
      setLineId(null);
      setReadyKitId(null);
      setSelections(defaultSelections(kt));
      setQuantity(kt.min_quantity);
      router.replace(`/builder?kit=${kt.id}`, { scroll: false });
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-brand text-4xl">{kt.name}</h1>
          {rkName && <p className="text-sm text-neutral-600">מבוסס על הערכה &quot;{rkName}&quot;</p>}
          {lineId && <p className="text-sm text-neutral-600">עריכת שורה קיימת בהזמנה</p>}
        </div>
        <button
          type="button"
          className="text-sm underline"
          onClick={() => {
            setKitTypeId(null);
            setReadyKitId(null);
            setLineId(null);
            router.replace("/builder", { scroll: false });
          }}
        >
          החלפת סוג יצירה
        </button>
      </div>
      <Builder
        catalog={catalog}
        kitTypeId={kt.id}
        selections={selections}
        onChange={(s) => setSelections(s)}
        quantity={quantity}
        onQuantityChange={setQuantity}
        readyKitId={readyKitId}
        quoteUrl="/api/public/quote"
        onQuote={setQuote}
      />
      <div className="no-print sticky bottom-0 z-30 mt-8 border-t-2 border-brand-ink bg-white/95 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!valid && <p className="ml-auto text-sm text-neutral-600">יש להשלים את שדות החובה כדי להמשיך</p>}
          {valid && quote && <p className="ml-auto text-sm">סה״כ לשורה: <strong>{ils(quote.line_total)}</strong></p>}
          {lines.length > 0 && !lineId && (
            <Link href="/order" className="px-3 py-2 text-sm underline">
              להזמנה ({lines.length})
            </Link>
          )}
          <button type="button" disabled={!valid} onClick={() => save("another")} className="frame px-4 py-2 text-sm hover:bg-brand-pink/40 disabled:opacity-40">
            {lineId ? "עדכון והרכבת ערכה נוספת" : "הוספה והרכבת ערכה נוספת"}
          </button>
          <button type="button" disabled={!valid} onClick={() => save("order")} className="bg-brand-ink px-5 py-2 text-sm text-white hover:bg-black disabled:opacity-40">
            {lineId ? "עדכון השורה והמשך" : "הוספה להזמנה"}
          </button>
        </div>
      </div>
    </div>
  );
}

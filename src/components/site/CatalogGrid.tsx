"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ImageRef, PublicTag } from "@/lib/types";
import { SiteImage, ils } from "./media";
import { colorSwatch } from "@/lib/colors";

export type CatalogItem = {
  kind: "ready" | "custom";
  id: string;
  kit_type_id: string;
  name: string;
  description: string | null;
  image: ImageRef | null;
  tag_ids: string[];
  price_from: number | null;
  price_quantity: number;
  orderable: boolean;
};

/** Same data source for the home page grid and /catalog (§5.2). "הכל" resets filters and is not a tag. */
export function CatalogGrid({
  items,
  kitTypes,
  tags,
  limit,
}: {
  items: CatalogItem[];
  kitTypes: { id: string; name: string }[];
  tags: PublicTag[];
  limit?: number;
}) {
  const [q, setQ] = useState("");
  const [kt, setKt] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState("");

  const usedTags = useMemo(() => {
    const used = new Set(items.flatMap((i) => i.tag_ids));
    return tags.filter((t) => used.has(t.id));
  }, [items, tags]);

  const filtered = items.filter((i) => {
    if (q && !(i.name + " " + (i.description ?? "")).includes(q.trim())) return false;
    if (kt && i.kit_type_id !== kt) return false;
    if (tagIds.length && !tagIds.every((t) => i.tag_ids.includes(t))) return false;
    if (maxPrice && (i.price_from === null || i.price_from > Number(maxPrice) * 100)) return false;
    return true;
  });
  const shown = limit ? filtered.slice(0, limit) : filtered;
  const reset = () => {
    setQ("");
    setKt("");
    setTagIds([]);
    setMaxPrice("");
  };
  const active = !!(q || kt || tagIds.length || maxPrice);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <input
          className="frame-thin min-w-0 flex-1 bg-white px-3 py-2 text-sm sm:max-w-64"
          placeholder="חיפוש ערכה"
          aria-label="חיפוש ערכה"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {kitTypes.length > 1 && (
          <select className="frame-thin bg-white px-3 py-2 text-sm" aria-label="סוג ערכה" value={kt} onChange={(e) => setKt(e.target.value)}>
            <option value="">כל סוגי הערכות</option>
            {kitTypes.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1 text-sm">
          עד
          <input
            type="number"
            min={0}
            inputMode="decimal"
            className="frame-thin w-24 bg-white px-2 py-2"
            aria-label="מחיר מרבי ליחידה בשקלים"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
          ₪ ליחידה
        </label>
      </div>
      {usedTags.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2" aria-label="סינון לפי תגית">
          <button
            type="button"
            aria-pressed={!active}
            onClick={reset}
            className={`rounded-full border-2 border-brand-ink px-4 py-1 text-sm transition hover:-translate-y-0.5 ${!active ? "bg-brand-ink text-white" : "bg-white hover:bg-[var(--pink)]"}`}
          >
            הכל
          </button>
          {usedTags.map((t) => {
            const on = tagIds.includes(t.id);
            const sw = t.group === "color" ? colorSwatch(t.name) : null;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => setTagIds(on ? tagIds.filter((x) => x !== t.id) : [...tagIds, t.id])}
                className={`inline-flex items-center gap-1.5 rounded-full border-2 border-brand-ink px-4 py-1 text-sm transition hover:-translate-y-0.5 ${on ? "bg-[var(--pink)] text-brand-ink" : "bg-white hover:bg-[var(--pink-soft)]"}`}
              >
                {sw && <span aria-hidden className="h-3 w-3 rounded-full border" style={{ background: sw }} />}
                {t.name}
              </button>
            );
          })}
        </div>
      )}

      {!shown.length ? (
        <div className="frame-thin p-10 text-center text-sm text-neutral-500">
          {items.length ? "לא נמצאו ערכות מתאימות לסינון" : "הקטלוג יתעדכן בקרוב"}
          {active && (
            <button className="mr-2 underline" onClick={reset}>
              ניקוי סינון
            </button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i) => {
            const href = i.kind === "ready" ? `/kit/${i.id}` : `/builder?kit=${i.kit_type_id}`;
            return (
              <li key={i.kind + i.id} className="group card-pop frame relative flex flex-col bg-white">
                <Link href={href} className="zoom block">
                  <SiteImage image={i.image} alt={i.name} className="aspect-square w-full bg-white" />
                </Link>
                {i.kind === "custom" && (
                  <span className="font-brand absolute right-3 top-3 rotate-3 rounded-full border-2 border-brand-ink bg-[var(--teal)] px-3 py-0.5 text-lg transition group-hover:rotate-0">
                    הרכבה אישית
                  </span>
                )}
                <div className="flex flex-1 flex-col gap-2 border-t-2 border-brand-ink p-4">
                  <h3 className="font-brand text-2xl leading-tight">
                    <Link href={href} className="link-u">
                      {i.name}
                    </Link>
                  </h3>
                  {i.description && <p className="line-clamp-2 text-sm text-neutral-600">{i.description}</p>}
                  {i.tag_ids.length > 0 && (
                    <p className="text-xs text-neutral-500">
                      {i.tag_ids
                        .map((t) => tags.find((x) => x.id === t)?.name)
                        .filter(Boolean)
                        .slice(0, 4)
                        .join(" · ")}
                    </p>
                  )}
                  <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                    <p className="text-sm">
                      {i.price_from !== null ? (
                        <>
                          החל מ־<strong className="text-base">{ils(i.price_from)}</strong> ליחידה
                          <span className="block text-xs text-neutral-500">בהזמנה של {i.price_quantity} ערכות</span>
                        </>
                      ) : (
                        <span className="text-neutral-500">{i.orderable ? "" : "לא זמין כרגע להזמנה"}</span>
                      )}
                    </p>
                    <div className="flex gap-1">
                      {i.kind === "ready" && (
                        <Link href={`/builder?ready=${i.id}`} className="btn btn-sm btn-ghost">
                          התאמה
                        </Link>
                      )}
                      <Link href={href} className="btn btn-sm btn-ink">
                        {i.kind === "ready" ? "צפייה" : "להרכבה"}
                      </Link>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {limit && filtered.length > limit && (
        <div className="mt-6 text-center">
          <Link href="/catalog" className="btn btn-ink">
            לכל הקטלוג
          </Link>
        </div>
      )}
    </div>
  );
}

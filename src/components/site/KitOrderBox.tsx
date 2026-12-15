"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Selections } from "@/lib/types";
import { useCart } from "./cart";
import { ils } from "./media";

type LineQuote = {
  errors: { message: string }[];
  unit_price_before_discount: number;
  discount_percent: number;
  unit_price_after_discount: number;
  line_total: number;
  special_price_applied: boolean;
};

export function KitOrderBox({
  readyKitId,
  kitTypeId,
  selections,
  minQuantity,
  orderable,
}: {
  readyKitId: string;
  kitTypeId: string;
  selections: Selections;
  minQuantity: number;
  orderable: boolean;
}) {
  const router = useRouter();
  const { upsert } = useCart();
  const [qty, setQty] = useState(minQuantity);
  const [q, setQ] = useState<LineQuote | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/public/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lines: [{ kit_type_id: kitTypeId, ready_kit_id: readyKitId, selections, quantity: Math.max(1, qty || 1) }] }),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setQ(d.lines[0]);
        setErr(null);
      } catch (e) {
        setErr((e as Error).message || "שגיאה בחישוב מחיר");
      }
    }, 250);
    return () => clearTimeout(t);
  }, [qty, kitTypeId, readyKitId, selections]);

  const ok = orderable && q && q.errors.length === 0;

  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <div className="frame space-y-4 bg-white p-5">
        <label className="flex items-center justify-between gap-2">
          <span>כמות ערכות</span>
          <input
            type="number"
            min={minQuantity}
            step={1}
            value={qty}
            onChange={(e) => setQty(Math.floor(Number(e.target.value)) || 0)}
            className="frame-thin w-28 px-2 py-1"
          />
        </label>
        <p className="text-xs text-neutral-500">מינימום להזמנה: {minQuantity}</p>
        <div aria-live="polite" className="space-y-1 border-t pt-3 text-sm">
          {err && <p className="text-red-700">{err}</p>}
          {q && (
            <>
              <div className="flex justify-between">
                <span>מחיר ליחידה</span>
                <span className={q.discount_percent ? "text-neutral-400 line-through" : ""}>{ils(q.unit_price_before_discount)}</span>
              </div>
              {q.discount_percent > 0 && (
                <div className="flex justify-between">
                  <span>אחרי הנחת כמות {q.discount_percent}%</span>
                  <span>{ils(q.unit_price_after_discount)}</span>
                </div>
              )}
              {q.special_price_applied && <p className="text-xs">מחיר מיוחד לערכה זו</p>}
              <div className="flex justify-between pt-1 text-lg font-semibold">
                <span>סה״כ</span>
                <span>{ils(q.line_total)}</span>
              </div>
              <p className="text-xs text-neutral-500">לא כולל משלוח</p>
              {q.errors.map((e, i) => (
                <p key={i} className="text-xs text-red-700">
                  {e.message}
                </p>
              ))}
            </>
          )}
        </div>
        {!orderable && <p className="text-sm text-red-700">חלק מרכיבי הערכה אינם זמינים כרגע. אפשר להתאים אותה עם חלופה.</p>}
        <button
          type="button"
          disabled={!ok}
          onClick={() => {
            upsert({ kit_type_id: kitTypeId, ready_kit_id: readyKitId, selections, quantity: qty });
            router.push("/order");
          }}
          className="w-full bg-brand-ink py-3 text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          הוספה להזמנה
        </button>
        <Link href={`/builder?ready=${readyKitId}`} className="frame block py-3 text-center hover:bg-brand-pink/40">
          התאמה אישית של הערכה
        </Link>
      </div>
    </aside>
  );
}

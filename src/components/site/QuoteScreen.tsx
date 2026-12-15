"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "./cart";
import { describeLine, useOrderQuote, useSiteCatalog } from "./order-data";
import { SiteImage, ils } from "./media";

/**
 * §5.5 quote: a printable page (the browser's "Save as PDF"). Not stored on the server and not
 * sent to the management app. No internal purchasing attributes (e.g. tassel base) are shown.
 */
export function QuoteScreen() {
  const { lines, ready } = useCart();
  const { catalog, error } = useSiteCatalog();
  const [customer, setCustomer] = useState("");
  const [shippingId, setShippingId] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const { quote } = useOrderQuote(lines, shippingId || null, ready);

  useEffect(() => {
    setNow(Date.now());
    try {
      const f = JSON.parse(sessionStorage.getItem("artiset_order_form_v1") ?? "null");
      if (f) {
        setCustomer(f.organization || f.customer_name || "");
        setShippingId(f.shipping_option_id || "");
      }
    } catch {
      /* ignore */
    }
  }, []);

  if (!ready || (!catalog && !error)) return <p className="py-16 text-center text-sm text-neutral-500">טוען…</p>;
  if (!catalog) return <p className="py-16 text-center text-red-700">{error}</p>;
  if (!lines.length)
    return (
      <div className="py-16 text-center">
        <p className="mb-4">אין ערכות בהזמנה להפקת הצעת מחיר.</p>
        <Link href="/catalog" className="underline">
          לקטלוג
        </Link>
      </div>
    );

  const biz = catalog.settings.business;
  const qs = catalog.settings.quote;
  const date = now ? new Date(now).toLocaleDateString("he-IL") : "";
  const validUntil = qs.validity_days && now ? new Date(now + qs.validity_days * 86400000).toLocaleDateString("he-IL") : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <div className="no-print mb-6 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block">שם מוסד / לקוח (אופציונלי)</span>
          <input className="frame-thin px-3 py-2" value={customer} onChange={(e) => setCustomer(e.target.value)} />
        </label>
        <button type="button" onClick={() => window.print()} className="bg-brand-ink px-5 py-2 text-white">
          הדפסה / שמירה כ־PDF
        </button>
        <Link href="/order" className="px-3 py-2 text-sm underline">
          חזרה להזמנה
        </Link>
      </div>

      <article className="frame bg-white p-8 print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-6 border-b-2 border-brand-ink pb-5">
          <div className="text-sm">
            <h1 className="font-brand text-4xl">הצעת מחיר</h1>
            <p className="mt-1">תאריך: {date}</p>
            {customer && <p>עבור: {customer}</p>}
            {validUntil && <p>בתוקף עד: {validUntil}</p>}
          </div>
          <div className="text-left text-sm">
            <Image src="/brand/logo.svg" alt="ARTISET ארטיסט" width={170} height={55} className="mr-auto" />
            <div className="mt-2 space-y-0.5 text-xs text-neutral-700">
              {biz.name && <p>{biz.name}</p>}
              {biz.phone && <p dir="ltr">{biz.phone}</p>}
              {biz.email && <p>{biz.email}</p>}
              {biz.address && <p>{biz.address}</p>}
            </div>
          </div>
        </header>

        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b border-brand-ink text-right">
              <th className="py-2">ערכה ורכיבים</th>
              <th className="py-2">כמות</th>
              <th className="py-2">מחיר ליחידה</th>
              <th className="py-2">הנחה</th>
              <th className="py-2 text-left">סה״כ</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const d = describeLine(catalog, l);
              const q = quote?.lines[i];
              return (
                <tr key={l.id} className="break-inside-avoid border-b align-top">
                  <td className="py-3">
                    <div className="flex gap-3">
                      <SiteImage image={d.image} alt={d.name} className="h-16 w-16 shrink-0" label="ללא תמונה" />
                      <div>
                        <p className="font-semibold">{d.name}</p>
                        <ul className="text-xs text-neutral-700">
                          {d.parts.map((p, j) => (
                            <li key={j}>
                              {p.label}: {p.value}
                              {p.qty > 1 && ` ×${p.qty}`}
                            </li>
                          ))}
                        </ul>
                        {q?.one_time_charges.map((c, j) => (
                          <p key={j} className="text-xs">
                            + {c.label} (חד־פעמי): {ils(c.amount)}
                          </p>
                        ))}
                        {q && q.errors.length > 0 && <p className="text-xs text-red-700">השורה אינה שלמה: {q.errors[0].message}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="py-3">{l.quantity}</td>
                  <td className="py-3">{q ? ils(q.unit_price_before_discount) : ""}</td>
                  <td className="py-3">{q && q.discount_percent ? `${q.discount_percent}% (${ils(q.unit_price_after_discount)})` : "—"}</td>
                  <td className="py-3 text-left">{q ? ils(q.line_total) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {quote && (
          <div className="mr-auto mt-4 w-full max-w-xs space-y-1 text-sm">
            <div className="flex justify-between">
              <span>סכום</span>
              <span>{ils(quote.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>משלוח</span>
              <span>{quote.shipping_option && quote.shipping_price !== null ? (quote.shipping_price ? ils(quote.shipping_price) : "ללא תוספת") : "ייקבע בהמשך"}</span>
            </div>
            <div className="flex justify-between border-t-2 border-brand-ink pt-1 text-base font-semibold">
              <span>{quote.is_final ? "סה״כ" : "סכום ביניים"}</span>
              <span>{ils(quote.total)}</span>
            </div>
          </div>
        )}

        <footer className="mt-8 space-y-1 border-t pt-4 text-xs text-neutral-600">
          {quote && !quote.is_final && <p>טרם נקבע מחיר סופי: עלות המשלוח תיקבע בהמשך.</p>}
          <p>הצעה זו אינה מהווה הזמנה ואינה מחייבת שמירת מחיר. ההזמנה כפופה לאישור.</p>
          <p>סמלי הצבע והתמונות להמחשה בלבד; הגוון בפועל עשוי להשתנות.</p>
          {qs.disclaimer && <p className="whitespace-pre-line">{qs.disclaimer}</p>}
        </footer>
      </article>
    </div>
  );
}

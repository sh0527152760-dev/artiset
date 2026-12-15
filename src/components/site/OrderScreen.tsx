"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { orderFormSchema, emptyOrderForm, type OrderForm } from "@/lib/order-form";
import { useCart } from "./cart";
import { describeLine, useOrderQuote, useSiteCatalog } from "./order-data";
import { SiteImage, ils } from "./media";

const FORM_KEY = "artiset_order_form_v1";
const inputCls = "frame-thin w-full bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-pink";

function F({ label, error, children, required, hint }: { label: string; error?: string; children: React.ReactNode; required?: boolean; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">
        {label}
        {required && <span className="text-red-700"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
      {error && (
        <span className="mt-1 block text-xs text-red-700" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

/**
 * §5.6 order request: summary of all kit lines without re-entering anything, editing,
 * shipping choice and the request form. Submission opens only after order intake is
 * tested end to end (phase 4) — until then nothing pretends to be sent.
 */
export function OrderScreen({ ordersOpen }: { ordersOpen: boolean }) {
  const { lines, ready, remove, duplicate, setQuantity } = useCart();
  const { catalog, error: catalogError } = useSiteCatalog();
  const [form, setForm] = useState<OrderForm>(emptyOrderForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<File[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const { quote, error: quoteError } = useOrderQuote(lines, form.shipping_option_id || null, ready);

  // keep the form between visits (customer details stay in this browser only)
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(FORM_KEY) ?? "null");
      if (saved) setForm({ ...emptyOrderForm(), ...saved, accept_terms: false as unknown as true });
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    sessionStorage.setItem(FORM_KEY, JSON.stringify(form));
  }, [form]);

  if (!ready || (!catalog && !catalogError)) return <p className="py-16 text-center text-sm text-neutral-500">טוען…</p>;
  if (catalogError || !catalog) return <p className="mx-auto max-w-xl py-16 text-center text-red-700">{catalogError}</p>;

  if (!lines.length)
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-brand mb-3 text-4xl">ההזמנה שלי</h1>
        <p className="mb-6 text-neutral-600">עוד לא נוספו ערכות להזמנה.</p>
        <div className="flex justify-center gap-3">
          <Link href="/catalog" className="frame px-5 py-2 hover:bg-brand-pink/40">
            לקטלוג
          </Link>
          <Link href="/builder" className="bg-brand-ink px-5 py-2 text-white">
            להרכבה אישית
          </Link>
        </div>
      </div>
    );

  const shipping = catalog.settings.shipping.options;
  const selectedShipping = shipping.find((o) => o.id === form.shipping_option_id);
  const set = (p: Partial<OrderForm>) => setForm((f) => ({ ...f, ...p }));
  const hasTerms = !!catalog.settings.pages.terms;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const r = orderFormSchema.safeParse(form);
    const errs: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) errs[i.path.join(".")] = errs[i.path.join(".")] ?? i.message;
    if (selectedShipping?.requires_address) {
      if (!form.address.city.trim()) errs["address.city"] = "יש להזין עיר";
      if (!form.address.street.trim()) errs["address.street"] = "יש להזין כתובת";
    }
    if (shipping.length === 0) delete errs.shipping_option_id;
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.querySelector<HTMLElement>("[role=alert]")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!quote?.valid) {
      setNotice("יש שורות שאינן תקינות בהזמנה. יש לעדכן אותן לפני השליחה.");
      return;
    }
    if (!ordersOpen) {
      setNotice("שליחת בקשות הזמנה דרך האתר תיפתח בקרוב. הפרטים נשמרו בדפדפן, ובינתיים אפשר להפיק הצעת מחיר וליצור קשר.");
      return;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-brand mb-6 text-4xl">ההזמנה שלי</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-8">
          <section aria-labelledby="lines-h">
            <h2 id="lines-h" className="sr-only">
              שורות ההזמנה
            </h2>
            <ul className="space-y-4">
              {lines.map((l, i) => {
                const d = describeLine(catalog, l);
                const q = quote?.lines[i];
                const problems = [...(q?.errors ?? []), ...(q?.cleared ?? [])];
                return (
                  <li key={l.id} className="frame bg-white">
                    <div className="flex flex-col gap-4 p-4 sm:flex-row">
                      <SiteImage image={d.image} alt={d.name} className="h-28 w-28 shrink-0" label="תמונה בקרוב" />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-brand text-2xl">{d.name}</h3>
                        {d.typeName !== d.name && <p className="text-xs text-neutral-500">{d.typeName}</p>}
                        <ul className="mt-2 grid gap-x-6 gap-y-0.5 text-sm sm:grid-cols-2">
                          {d.parts.map((p, j) => (
                            <li key={j}>
                              <span className="text-neutral-500">{p.label}:</span> {p.value}
                              {p.qty > 1 && ` ×${p.qty}`}
                            </li>
                          ))}
                        </ul>
                        {problems.length > 0 && (
                          <p className="mt-2 text-sm text-red-700" role="alert">
                            {problems[0].message}.{" "}
                            <Link href={`/builder?line=${l.id}`} className="underline">
                              לעדכון השורה
                            </Link>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 border-t-2 border-brand-ink px-4 py-3 text-sm">
                      <label className="flex items-center gap-2">
                        כמות
                        <input
                          type="number"
                          min={1}
                          className="frame-thin w-24 px-2 py-1"
                          value={l.quantity}
                          onChange={(e) => setQuantity(l.id, Math.max(1, Math.floor(Number(e.target.value)) || 1))}
                        />
                      </label>
                      {q && (
                        <span>
                          {q.discount_percent > 0 ? (
                            <>
                              <s className="text-neutral-400">{ils(q.unit_price_before_discount)}</s> {ils(q.unit_price_after_discount)} ליחידה (הנחה {q.discount_percent}%)
                            </>
                          ) : (
                            <>{ils(q.unit_price_after_discount)} ליחידה</>
                          )}
                          {q.one_time_charges.map((c, j) => (
                            <span key={j} className="block text-xs text-neutral-500">
                              + {c.label}: {ils(c.amount)}
                            </span>
                          ))}
                        </span>
                      )}
                      <span className="mr-auto font-semibold">{q ? ils(q.line_total) : ""}</span>
                      <Link href={`/builder?line=${l.id}`} className="underline">
                        עריכה
                      </Link>
                      <button type="button" className="underline" onClick={() => duplicate(l.id)}>
                        שכפול
                      </button>
                      <button type="button" className="text-red-700 underline" onClick={() => confirm("להסיר את השורה?") && remove(l.id)}>
                        הסרה
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link href="/builder" className="frame mt-4 inline-block px-4 py-2 text-sm hover:bg-brand-pink/40">
              + הוספת ערכה נוספת
            </Link>
          </section>

          <form onSubmit={submit} noValidate className="frame space-y-5 bg-white p-5" aria-labelledby="form-h">
            <h2 id="form-h" className="font-brand text-3xl">
              פרטים לבקשת ההזמנה
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label="שם המזמין/ה" required error={errors.customer_name}>
                <input className={inputCls} autoComplete="name" value={form.customer_name} onChange={(e) => set({ customer_name: e.target.value })} />
              </F>
              <F label="מוסד / חברה" error={errors.organization}>
                <input className={inputCls} autoComplete="organization" value={form.organization} onChange={(e) => set({ organization: e.target.value })} />
              </F>
              <F label="מייל" required error={errors.email}>
                <input className={inputCls} type="email" dir="ltr" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
              </F>
              <F label="טלפון" required error={errors.phone}>
                <input className={inputCls} type="tel" dir="ltr" autoComplete="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
              </F>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                משלוח או איסוף <span className="text-red-700">*</span>
              </legend>
              {shipping.length === 0 ? (
                <p className="text-sm text-neutral-600">אפשרויות המשלוח והאיסוף ייקבעו מולכם לאחר קבלת הבקשה.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {shipping.map((o) => (
                    <label key={o.id} className={`frame-thin cursor-pointer px-3 py-2 text-sm ${form.shipping_option_id === o.id ? "bg-brand-pink" : "bg-white"}`}>
                      <input type="radio" name="shipping" className="sr-only" checked={form.shipping_option_id === o.id} onChange={() => set({ shipping_option_id: o.id })} />
                      {o.label} {o.price !== null ? `(${o.price ? ils(o.price) : "ללא תוספת"})` : "(מחיר ייקבע בהמשך)"}
                    </label>
                  ))}
                </div>
              )}
              {errors.shipping_option_id && (
                <p className="mt-1 text-xs text-red-700" role="alert">
                  {errors.shipping_option_id}
                </p>
              )}
            </fieldset>
            {selectedShipping?.requires_address && (
              <div className="grid gap-4 sm:grid-cols-3">
                <F label="עיר" required error={errors["address.city"]}>
                  <input className={inputCls} autoComplete="address-level2" value={form.address.city} onChange={(e) => set({ address: { ...form.address, city: e.target.value } })} />
                </F>
                <F label="רחוב ומספר" required error={errors["address.street"]}>
                  <input className={inputCls} autoComplete="street-address" value={form.address.street} onChange={(e) => set({ address: { ...form.address, street: e.target.value } })} />
                </F>
                <F label="הערות למשלוח">
                  <input className={inputCls} value={form.address.notes} onChange={(e) => set({ address: { ...form.address, notes: e.target.value } })} />
                </F>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <F label="תאריך יעד לקבלת הערכות" required error={errors.target_date} hint="התאריך כפוף לאישור ואינו מאושר אוטומטית">
                <input className={inputCls} type="date" value={form.target_date} onChange={(e) => set({ target_date: e.target.value })} />
              </F>
              <F label="תאריך הפעילות (אופציונלי)" error={errors.event_date}>
                <input className={inputCls} type="date" value={form.event_date} onChange={(e) => set({ event_date: e.target.value })} />
              </F>
            </div>

            <F label="קבצים (לוגו, גרפיקה, משפטים)" hint="אפשר לצרף עכשיו או לשלוח בהמשך">
              <input
                type="file"
                multiple
                className="text-sm"
                onChange={(e) => setFiles([...(e.target.files ?? [])])}
                accept=".png,.jpg,.jpeg,.pdf,.svg,.ai,.eps,.psd,.doc,.docx,.txt"
              />
            </F>
            {files.length > 0 && <p className="text-xs text-neutral-600">{files.map((f) => f.name).join(", ")}</p>}

            <F label="בקשות והערות">
              <textarea className={inputCls} rows={4} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </F>

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#3c3c3b]" checked={!!form.accept_terms} onChange={(e) => set({ accept_terms: e.target.checked as true })} />
              <span>
                קראתי ואני מאשר/ת את{" "}
                {hasTerms ? (
                  <Link href="/terms" target="_blank" className="underline">
                    התנאים
                  </Link>
                ) : (
                  "התנאים"
                )}
                . ידוע לי שזו בקשת הזמנה הכפופה לאישור.
              </span>
            </label>
            {errors.accept_terms && (
              <p className="text-xs text-red-700" role="alert">
                {errors.accept_terms}
              </p>
            )}

            {notice && (
              <p className="frame-thin bg-brand-pink/30 p-3 text-sm" role="status">
                {notice}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="bg-brand-ink px-6 py-3 text-white hover:bg-black">
                שליחת בקשת הזמנה
              </button>
              <Link href="/quote" className="frame px-6 py-3 hover:bg-brand-pink/40">
                הפקת הצעת מחיר
              </Link>
            </div>
            {!ordersOpen && <p className="text-xs text-neutral-500">שליחת הבקשות דרך האתר תיפתח בקרוב.</p>}
          </form>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="frame space-y-2 bg-white p-5 text-sm" aria-live="polite">
            <h2 className="font-brand text-2xl">סיכום</h2>
            {quoteError && <p className="text-red-700">{quoteError}</p>}
            {quote && (
              <>
                <div className="flex justify-between">
                  <span>ערכות</span>
                  <span>{quote.total_kits}</span>
                </div>
                {quote.discount > 0 && (
                  <div className="flex justify-between">
                    <span>הנחות כמות</span>
                    <span>−{ils(quote.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>סכום ערכות ותוספות</span>
                  <span>{ils(quote.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>משלוח</span>
                  <span>{quote.shipping_option ? (quote.shipping_price === null ? "ייקבע בהמשך" : quote.shipping_price ? ils(quote.shipping_price) : "ללא תוספת") : "טרם נבחר"}</span>
                </div>
                <div className="flex justify-between border-t-2 border-brand-ink pt-2 text-lg font-semibold">
                  <span>{quote.is_final ? "סה״כ" : "סכום ביניים"}</span>
                  <span>{ils(quote.total)}</span>
                </div>
                {!quote.is_final && <p className="text-xs text-neutral-600">טרם נקבע מחיר סופי: עלות המשלוח תיקבע בהמשך.</p>}
                <p className="text-xs text-neutral-500">המחירים כוללים את כל הבחירות ומחושבים מחדש בכל שינוי. ההזמנה כפופה לאישור.</p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

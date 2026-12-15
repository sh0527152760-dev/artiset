"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Builder, type BuilderCatalog, type QuoteLine } from "@/components/builder/Builder";
import { defaultSelections } from "@/lib/builder/resolve";
import type { Selections } from "@/lib/types";
import { api, describeError } from "@/components/admin/api";
import { Button, ErrorBox, Field, Loading, MoneyInput, PageHeader, cx, ils, inputCls, useToast } from "@/components/admin/ui";
import { addDays, today, type Order } from "./common";

type Line = { key: string; kit_type_id: string; selections: Selections; quantity: number; price: number | null; name: string };

/**
 * §7 manual order (phone, WhatsApp, returning customer). Lines are built with the same
 * builder and priced by the same pricing service; prices can be adjusted on the order page.
 */
export function ManualOrder() {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const [catalog, setCatalog] = useState<BuilderCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [c, setC] = useState({
    customer_name: "",
    email: "",
    phone: "",
    organization: "",
    delivery: "איסוף",
    city: "",
    street: "",
    target_date: addDays(today(), 21),
    event_date: "",
    admin_notes: "",
  });
  const [shipping, setShipping] = useState<number | null>(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [kt, setKt] = useState("");
  const [sel, setSel] = useState<Selections>({});
  const [qty, setQty] = useState(1);
  const [quote, setQuote] = useState<QuoteLine | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<BuilderCatalog>("/api/admin/catalog").then(setCatalog).catch((e) => setError(describeError(e)));
    const from = sp.get("from");
    if (from)
      api<Order>(`/api/app/orders/${from}`)
        .then((o) =>
          setC((x) => ({
            ...x,
            customer_name: o.customer_name,
            email: o.email,
            phone: o.phone,
            organization: o.organization,
            city: o.address?.city ?? "",
            street: o.address?.street ?? "",
          })),
        )
        .catch(() => {});
  }, [sp]);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!catalog) return <Loading />;

  const pick = (id: string) => {
    setKt(id);
    const k = catalog.kit_types.find((x) => x.id === id);
    if (k) {
      setSel(defaultSelections(k));
      setQty(k.min_quantity);
    }
  };

  const addLine = () => {
    if (!quote || quote.errors.some((e) => e.code !== "below_min_quantity")) {
      toast("ההרכבה לא שלמה", "error");
      return;
    }
    const k = catalog.kit_types.find((x) => x.id === kt)!;
    setLines([...lines, { key: crypto.randomUUID(), kit_type_id: kt, selections: sel, quantity: qty, price: quote.line_total, name: k.name }]);
    setKt("");
    setQuote(null);
  };

  const submit = async () => {
    if (!c.customer_name.trim()) return toast("יש להזין שם לקוח", "error");
    if (!lines.length) return toast("יש להוסיף לפחות שורת ערכה אחת", "error");
    setBusy(true);
    try {
      const o = await api<{ id: string }>("/api/app/orders", {
        method: "POST",
        json: {
          customer_name: c.customer_name,
          email: c.email.trim(),
          phone: c.phone,
          organization: c.organization,
          address: c.street || c.city ? { city: c.city, street: c.street, notes: "" } : null,
          delivery_method: { option_id: null, label: c.delivery || "ייקבע בהמשך", requires_address: !!c.street },
          target_date: c.target_date,
          event_date: c.event_date || null,
          confirmed_delivery_date: null,
          customer_notes: null,
          admin_notes: c.admin_notes || null,
          shipping_price: shipping,
          lines: lines.map((l) => ({ kit_type_id: l.kit_type_id, selections: l.selections, quantity: l.quantity })),
        },
      });
      router.push(`/app/orders/${o.id}`);
    } catch (e) {
      toast(describeError(e), "error");
      setBusy(false);
    }
  };

  const input = (k: keyof typeof c, label: string, p: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      <input className={inputCls} value={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.value })} {...p} />
    </Field>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="הזמנה ידנית" />
      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">לקוח ואספקה</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {input("customer_name", "שם *")}
          {input("organization", "מוסד / חברה")}
          {input("email", "מייל", { dir: "ltr", type: "email" })}
          {input("phone", "טלפון", { dir: "ltr" })}
          {input("delivery", "משלוח / איסוף")}
          {input("city", "עיר")}
          {input("street", "רחוב ומספר")}
          <Field label="משלוח" hint="ריק = טרם נקבע">
            <MoneyInput value={shipping} allowNull onChange={setShipping} ariaLabel="מחיר משלוח" />
          </Field>
          {input("target_date", "תאריך יעד *", { type: "date" })}
          {input("event_date", "תאריך פעילות", { type: "date" })}
        </div>
        <div className="mt-3">
          <Field label="הערות פנימיות">
            <textarea className={inputCls} rows={2} value={c.admin_notes} onChange={(e) => setC({ ...c, admin_notes: e.target.value })} />
          </Field>
        </div>
      </section>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">שורות ערכה</h2>
        {lines.length > 0 && (
          <ul className="mb-4 divide-y rounded border text-sm">
            {lines.map((l, i) => (
              <li key={l.key} className="flex items-center gap-3 p-2">
                <span className="flex-1">
                  {i + 1}. {l.name} × {l.quantity}
                </span>
                <span>{ils(l.price)}</span>
                <button type="button" className="text-xs text-red-700 underline" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}>
                  הסרה
                </button>
              </li>
            ))}
          </ul>
        )}
        <Field label="סוג ערכה לשורה חדשה">
          <select className={cx(inputCls, "max-w-sm")} value={kt} onChange={(e) => pick(e.target.value)}>
            <option value="">בחירה…</option>
            {catalog.kit_types.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </Field>
        {kt && (
          <div className="mt-4">
            <Builder
              catalog={catalog}
              kitTypeId={kt}
              selections={sel}
              onChange={(s) => setSel(s)}
              quantity={qty}
              onQuantityChange={setQty}
              quoteUrl="/api/admin/quote"
              admin
              onQuote={setQuote}
            />
            <p className="mt-2 text-xs text-neutral-500">בהזמנה ידנית אפשר גם כמות קטנה מהמינימום.</p>
            <Button className="mt-3" onClick={addLine}>
              הוספת השורה להזמנה
            </Button>
          </div>
        )}
      </section>

      <div className="flex gap-3">
        <Button onClick={submit} disabled={busy}>
          יצירת ההזמנה
        </Button>
        <Button variant="ghost" onClick={() => router.push("/app/orders")}>
          ביטול
        </Button>
      </div>
    </div>
  );
}

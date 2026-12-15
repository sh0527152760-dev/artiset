"use client";

import { useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, ErrorBox, Field, Loading, MoneyInput, PageHeader, TextInput, Toggle, inputCls, useToast } from "@/components/admin/ui";
import { validateTiers, type PricingSettings } from "@/lib/pricing/pricing";

type Shipping = { options: { id: string; label: string; price: number | null; requires_address: boolean }[] };
type Addons = { items: { id: string; label: string; amount: number; scope: "line" | "order" }[] };
const rid = () => crypto.randomUUID().slice(0, 8);

export default function PricingPage() {
  const toast = useToast();
  const [pricing, setPricing] = useState<PricingSettings | null>(null);
  const [shipping, setShipping] = useState<Shipping | null>(null);
  const [addons, setAddons] = useState<Addons | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<PricingSettings>("/api/admin/settings/pricing"), api<Shipping>("/api/admin/settings/shipping"), api<Addons>("/api/admin/settings/addons")])
      .then(([p, s, a]) => {
        setPricing(p);
        setShipping(s);
        setAddons(a);
      })
      .catch((e) => setError(describeError(e)));
  }, []);

  const save = async (key: string, value: unknown) => {
    try {
      await api(`/api/admin/settings/${key}`, { method: "PUT", json: value });
      toast("נשמר");
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!pricing || !shipping || !addons) return <Loading />;
  const tierError = validateTiers(pricing.discount_tiers);

  return (
    <div className="space-y-6">
      <PageHeader title="תמחור והנחות" />
      <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
        סביבת פיתוח: מדיניות ההנחות, עלויות המשלוח והתוספות טרם אושרו (סעיף 15 באיפיון). אין להזין כאן ערכים אמיתיים לפני אישור.
      </p>

      <section className="space-y-3 rounded-lg border bg-white p-4">
        <h2 className="font-semibold">מדרגות הנחת כמות</h2>
        {pricing.discount_tiers.map((t, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            מ־
            <TextInput
              type="number"
              min={1}
              className="w-24"
              aria-label="סף כמות"
              value={t.min_quantity}
              onChange={(e) => setPricing({ ...pricing, discount_tiers: pricing.discount_tiers.map((x, j) => (j === i ? { ...x, min_quantity: Math.floor(Number(e.target.value)) } : x)) })}
            />
            ערכות:
            <TextInput
              type="number"
              min={0}
              max={100}
              step={0.5}
              className="w-24"
              aria-label="אחוז הנחה"
              value={t.discount_percent}
              onChange={(e) => setPricing({ ...pricing, discount_tiers: pricing.discount_tiers.map((x, j) => (j === i ? { ...x, discount_percent: Number(e.target.value) } : x)) })}
            />
            % הנחה
            <Button variant="ghost" aria-label="הסרה" onClick={() => setPricing({ ...pricing, discount_tiers: pricing.discount_tiers.filter((_, j) => j !== i) })}>
              ✕
            </Button>
          </div>
        ))}
        {tierError && <p className="text-sm text-red-600">{tierError}</p>}
        <Button variant="secondary" onClick={() => setPricing({ ...pricing, discount_tiers: [...pricing.discount_tiers, { min_quantity: 1, discount_percent: 0 }] })}>
          + מדרגה
        </Button>
        <Field label="חישוב ההנחה">
          <select className={inputCls} value={pricing.discount_scope} onChange={(e) => setPricing({ ...pricing, discount_scope: e.target.value as "line" | "order" })}>
            <option value="line">לפי כמות בכל שורת ערכה (ברירת מחדל)</option>
            <option value="order">לפי סך הערכות בהזמנה</option>
          </select>
        </Field>
        <Toggle
          label="הנחת כמות מצטברת עם מחיר מיוחד"
          checked={pricing.special_price_stacks_with_discount}
          onChange={(v) => setPricing({ ...pricing, special_price_stacks_with_discount: v })}
        />
        <div>
          <Button
            disabled={!!tierError}
            onClick={() => save("pricing", { ...pricing, discount_tiers: [...pricing.discount_tiers].sort((a, b) => a.min_quantity - b.min_quantity) })}
          >
            שמירת הנחות
          </Button>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-white p-4">
        <h2 className="font-semibold">משלוח ואיסוף</h2>
        <p className="text-xs text-neutral-500">מחיר ריק = ייקבע בהמשך (הלקוח יראה סכום ביניים ולא מחיר סופי).</p>
        {shipping.options.map((o, i) => (
          <div key={o.id} className="flex flex-wrap items-center gap-2">
            <TextInput className="max-w-60" aria-label="שם האפשרות" value={o.label} onChange={(e) => setShipping({ options: shipping.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
            <MoneyInput className="w-32" allowNull ariaLabel="מחיר" placeholder="ייקבע בהמשך" value={o.price} onChange={(v) => setShipping({ options: shipping.options.map((x, j) => (j === i ? { ...x, price: v } : x)) })} />
            <Toggle label="דורש כתובת" checked={o.requires_address} onChange={(v) => setShipping({ options: shipping.options.map((x, j) => (j === i ? { ...x, requires_address: v } : x)) })} />
            <Button variant="ghost" aria-label="הסרה" onClick={() => setShipping({ options: shipping.options.filter((_, j) => j !== i) })}>
              ✕
            </Button>
          </div>
        ))}
        <Button variant="secondary" onClick={() => setShipping({ options: [...shipping.options, { id: rid(), label: "", price: null, requires_address: true }] })}>
          + אפשרות
        </Button>
        <div>
          <Button onClick={() => save("shipping", shipping)}>שמירת משלוח</Button>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-white p-4">
        <h2 className="font-semibold">תוספות חד-פעמיות</h2>
        <p className="text-xs text-neutral-500">תוספות לשורת ערכה או להזמנה כולה (למשל הכנת גרפיקה). אינן מוזלות.</p>
        {addons.items.map((o, i) => (
          <div key={o.id} className="flex flex-wrap items-center gap-2">
            <TextInput className="max-w-60" aria-label="שם התוספת" value={o.label} onChange={(e) => setAddons({ items: addons.items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
            <MoneyInput className="w-32" ariaLabel="סכום" value={o.amount} onChange={(v) => setAddons({ items: addons.items.map((x, j) => (j === i ? { ...x, amount: v ?? 0 } : x)) })} />
            <select className={`${inputCls} max-w-40`} aria-label="היקף" value={o.scope} onChange={(e) => setAddons({ items: addons.items.map((x, j) => (j === i ? { ...x, scope: e.target.value as "line" | "order" } : x)) })}>
              <option value="line">לשורת ערכה</option>
              <option value="order">להזמנה</option>
            </select>
            <Button variant="ghost" aria-label="הסרה" onClick={() => setAddons({ items: addons.items.filter((_, j) => j !== i) })}>
              ✕
            </Button>
          </div>
        ))}
        <Button variant="secondary" onClick={() => setAddons({ items: [...addons.items, { id: rid(), label: "", amount: 0, scope: "line" }] })}>
          + תוספת
        </Button>
        <div>
          <Button onClick={() => save("addons", addons)}>שמירת תוספות</Button>
        </div>
      </section>
    </div>
  );
}

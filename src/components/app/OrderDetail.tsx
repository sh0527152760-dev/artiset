"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ORDER_STATUSES, isLockedStatus, orderTotals, statusLabel, type OrderCharge, type OrderItem, type OrderStatus } from "@/lib/orders";
import type { PublicTag } from "@/lib/types";
import { api, describeError } from "@/components/admin/api";
import { Button, ErrorBox, Field, Loading, MoneyInput, Thumb, cx, ils, inputCls, useToast } from "@/components/admin/ui";
import { DueDate, StatusBadge, fmtDate, fmtDateTime, type Order } from "./common";

type Draft = Pick<
  Order,
  | "customer_name"
  | "email"
  | "phone"
  | "organization"
  | "address"
  | "delivery_method"
  | "target_date"
  | "event_date"
  | "confirmed_delivery_date"
  | "admin_notes"
  | "shipping_price"
  | "extra_charges"
  | "items"
>;

const draftOf = (o: Order): Draft => ({
  customer_name: o.customer_name,
  email: o.email,
  phone: o.phone,
  organization: o.organization,
  address: o.address,
  delivery_method: o.delivery_method,
  target_date: o.target_date,
  event_date: o.event_date,
  confirmed_delivery_date: o.confirmed_delivery_date,
  admin_notes: o.admin_notes,
  shipping_price: o.shipping_price,
  extra_charges: o.extra_charges,
  items: o.items,
});

/** §8.3 single order: customer, lines with components, files, price edits, status and history. */
export function OrderDetail({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [changeNote, setChangeNote] = useState("");
  const [colors, setColors] = useState<PublicTag[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const o = await api<Order>(`/api/app/orders/${id}`);
      setOrder(o);
      setDraft(draftOf(o));
      setError(null);
    } catch (e) {
      setError(describeError(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
    api<PublicTag[]>("/api/admin/tags")
      .then((t) => setColors(t.filter((x) => x.group === "color")))
      .catch(() => {});
  }, [load]);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!order || !draft) return <Loading />;

  const dirty = JSON.stringify(draftOf(order)) !== JSON.stringify(draft);
  const locked = isLockedStatus(order.status as OrderStatus);
  const preview = orderTotals({ items: draft.items, extra_charges: draft.extra_charges, shipping_price: draft.shipping_price });
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const setItem = (itemId: string, p: Partial<OrderItem>) => set({ items: draft.items.map((l) => (l.id === itemId ? { ...l, ...p } : l)) });
  const canceled = order.status === "canceled";

  const save = async () => {
    if (locked && !changeNote.trim()) {
      toast("ההזמנה כבר מאושרת: יש לכתוב את סיבת השינוי", "error");
      document.getElementById("change-note")?.focus();
      return;
    }
    setBusy(true);
    try {
      const o = await api<Order>(`/api/app/orders/${id}`, {
        method: "PATCH",
        json: {
          ...draft,
          email: draft.email,
          items: draft.items.map((l) => {
            const orig = order.items.find((x) => x.id === l.id)!;
            const base_colors = Object.fromEntries(
              l.components.filter((c, i) => c.base_color_id !== orig.components[i]?.base_color_id).map((c) => [c.id, c.base_color_id]),
            );
            return {
              id: l.id,
              quantity: l.quantity,
              unit_price_after_discount: l.unit_price_after_discount,
              extra_charges: l.extra_charges,
              ...(Object.keys(base_colors).length ? { base_colors } : {}),
            };
          }),
          change_note: changeNote.trim(),
        },
      });
      setOrder(o);
      setDraft(draftOf(o));
      setChangeNote("");
      toast("נשמר");
    } catch (e) {
      toast(describeError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (status: string) => {
    const note = status === "canceled" ? prompt("סיבת הביטול (תישמר בהיסטוריה)") : "";
    if (note === null) return;
    try {
      const o = await api<Order>(`/api/app/orders/${id}/status`, { method: "POST", json: { status, ...(note ? { note } : {}) } });
      setOrder(o);
      setDraft(draftOf(o));
      toast(`הסטטוס עודכן ל"${statusLabel(status)}"`);
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const duplicate = async () => {
    if (!confirm("ליצור הזמנה חדשה עם אותם פרטים ושורות?")) return;
    try {
      const r = await api<{ id: string }>(`/api/app/orders/${id}/duplicate`, { method: "POST" });
      router.push(`/app/orders/${r.id}`);
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const upload = async (file: File, itemId: string | null) => {
    const fd = new FormData();
    fd.append("file", file);
    if (itemId) fd.append("item_id", itemId);
    try {
      const o = await api<Order>(`/api/app/orders/${id}/attachments`, { method: "POST", body: fd });
      setOrder(o);
      setDraft((d) => (d ? { ...d, items: o.items.map((l) => ({ ...(d.items.find((x) => x.id === l.id) ?? l), attachments: l.attachments })) } : d));
      toast("הקובץ נוסף");
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const approve = async (attId: string, approval: string) => {
    try {
      const o = await api<Order>(`/api/app/orders/${id}/attachments/${attId}`, { method: "PATCH", json: { approval: approval || null } });
      setOrder({ ...order, attachments: o.attachments });
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const addNote = async (note: string) => {
    try {
      const o = await api<Order>(`/api/app/orders/${id}/note`, { method: "POST", json: { note } });
      setOrder({ ...order, status_history: o.status_history });
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const fileUrl = (key: string, name: string) => `/api/admin/files/${key}?name=${encodeURIComponent(name)}`;
  const needsBase = order.items.some((l) => l.components.some((c) => c.base_needs_decision && !c.base_color_id));

  return (
    <div className="space-y-6 print:space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/app/orders" className="no-print text-xs text-neutral-500 underline">
            ← כל ההזמנות
          </Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold">
            הזמנה {order.order_number} <StatusBadge status={order.status} />
          </h1>
          <p className="text-sm text-neutral-500">
            {order.source === "website" ? "התקבלה מהאתר" : "הזמנה ידנית"} · {fmtDateTime(order.created_at)}
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <label className="text-sm">
            <span className="sr-only">שינוי סטטוס</span>
            <select className={cx(inputCls, "w-auto")} value={order.status} onChange={(e) => void changeStatus(e.target.value)}>
              {ORDER_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <Link href={`/app/orders/${id}/prep`}>
            <Button variant="secondary">רשימת הכנה</Button>
          </Link>
          <Link href={`/app/purchasing?import=${id}`}>
            <Button variant="secondary">הוספת רכיבים לרכש</Button>
          </Link>
          <Button variant="secondary" onClick={() => window.print()}>
            הדפסה
          </Button>
          <Button variant="secondary" onClick={duplicate}>
            שכפול
          </Button>
        </div>
      </div>

      {needsBase && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          יש גדיל שצבע הבסיס שלו לא נקבע. יש לבחור בסיס בשורת הערכה לפני רכש והכנה.
        </p>
      )}
      {canceled && <p className="rounded-md border bg-neutral-50 p-3 text-sm text-neutral-600">ההזמנה מבוטלת. אי אפשר לשנות בה פרטים.</p>}

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">לקוח ואספקה</h2>
        <fieldset disabled={canceled} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="שם">
            <input className={inputCls} value={draft.customer_name} onChange={(e) => set({ customer_name: e.target.value })} />
          </Field>
          <Field label="מוסד / חברה">
            <input className={inputCls} value={draft.organization} onChange={(e) => set({ organization: e.target.value })} />
          </Field>
          <Field label="מייל">
            <input className={inputCls} dir="ltr" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label="טלפון">
            <input className={inputCls} dir="ltr" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label="משלוח / איסוף">
            <input
              className={inputCls}
              value={draft.delivery_method.label}
              onChange={(e) => set({ delivery_method: { ...draft.delivery_method, label: e.target.value } })}
            />
          </Field>
          <Field label="כתובת">
            <input
              className={inputCls}
              value={draft.address ? `${draft.address.street}${draft.address.city ? `, ${draft.address.city}` : ""}` : ""}
              placeholder="—"
              onChange={(e) => {
                const [street, ...rest] = e.target.value.split(",");
                set({ address: e.target.value ? { street: street.trim(), city: rest.join(",").trim(), notes: draft.address?.notes ?? "" } : null });
              }}
            />
          </Field>
          <Field label="תאריך יעד מבוקש">
            <input type="date" className={inputCls} value={draft.target_date} onChange={(e) => set({ target_date: e.target.value })} />
          </Field>
          <Field label="תאריך אספקה מאושר" hint="התאריך המבוקש אינו מאושר אוטומטית">
            <input
              type="date"
              className={inputCls}
              value={draft.confirmed_delivery_date ?? ""}
              onChange={(e) => set({ confirmed_delivery_date: e.target.value || null })}
            />
          </Field>
          <Field label="תאריך פעילות">
            <input type="date" className={inputCls} value={draft.event_date ?? ""} onChange={(e) => set({ event_date: e.target.value || null })} />
          </Field>
        </fieldset>
        <p className="mt-2 text-sm">
          יעד: <DueDate date={order.confirmed_delivery_date ?? order.target_date} status={order.status} />
        </p>
        {order.address?.notes && <p className="mt-1 text-sm text-neutral-600">הערות למשלוח: {order.address.notes}</p>}
        {order.customer_notes && (
          <div className="mt-3 rounded-md bg-brand-pink/20 p-3 text-sm">
            <p className="mb-1 text-xs font-semibold">בקשות והערות הלקוח</p>
            <p className="whitespace-pre-wrap">{order.customer_notes}</p>
          </div>
        )}
        <div className="mt-3">
          <Field label="הערות פנימיות">
            <textarea className={inputCls} rows={2} value={draft.admin_notes ?? ""} onChange={(e) => set({ admin_notes: e.target.value || null })} />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">שורות ערכה ({order.items.reduce((s, l) => s + l.quantity, 0)} ערכות)</h2>
        {draft.items.map((l, li) => {
          const lineFiles = order.attachments.filter((a) => a.item_id === l.id);
          return (
            <article key={l.id} className="rounded-lg border bg-white">
              <div className="flex flex-wrap gap-4 p-4">
                <Thumb image={l.image} alt={l.kit_name} size={88} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-semibold">
                    {li + 1}. {l.kit_name}
                  </h3>
                  {l.kit_type_name !== l.kit_name && <p className="text-xs text-neutral-500">{l.kit_type_name}</p>}
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-right text-xs text-neutral-500">
                        <tr>
                          <th className="py-1 pl-2">בחירה</th>
                          <th className="py-1 pl-2">רכיב</th>
                          <th className="py-1 pl-2">מידה</th>
                          <th className="py-1 pl-2">צבע בסיס (פנימי)</th>
                          <th className="py-1 pl-2">לערכה</th>
                          <th className="py-1 pl-2">סה״כ</th>
                          <th className="py-1 pl-2">מחיר</th>
                        </tr>
                      </thead>
                      <tbody>
                        {l.components.map((c, ci) => (
                          <tr key={c.id} className="border-t">
                            <td className="py-1 pl-2 text-neutral-500">{c.field_label || c.type_name}</td>
                            <td className="py-1 pl-2">
                              <span className="inline-flex items-center gap-2">
                                <Thumb image={c.image} alt={c.name} size={28} />
                                {c.name}
                              </span>
                            </td>
                            <td className="py-1 pl-2">{c.size_label ?? "—"}</td>
                            <td className="py-1 pl-2">
                              {c.base_needs_decision || c.base_color_id ? (
                                <select
                                  aria-label={`צבע בסיס ל${c.name}`}
                                  disabled={canceled}
                                  className={cx(inputCls, "w-auto py-0.5", !c.base_color_id && "border-amber-400 bg-amber-50")}
                                  value={c.base_color_id ?? ""}
                                  onChange={(e) => {
                                    const bid = e.target.value || null;
                                    const comps = l.components.map((x, xi) =>
                                      xi === ci ? { ...x, base_color_id: bid, base_color_name: colors.find((t) => t.id === bid)?.name ?? null } : x,
                                    );
                                    setItem(l.id, { components: comps });
                                  }}
                                >
                                  <option value="">לא נקבע</option>
                                  {colors.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="py-1 pl-2">{c.quantity_per_kit}</td>
                            <td className="py-1 pl-2 font-medium">{c.quantity_per_kit * l.quantity}</td>
                            <td className="py-1 pl-2 text-neutral-500">
                              {ils(c.unit_price)}
                              {c.unit_cost !== null && <span className="block text-xs">עלות {ils(c.unit_cost)}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {l.personalization.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-sm">
                      {l.personalization.map((p) => (
                        <li key={p.field_id}>
                          <span className="text-neutral-500">{p.label}:</span> <span className="whitespace-pre-wrap">{p.value}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {lineFiles.length > 0 && (
                    <p className="mt-2 text-sm">
                      קבצים לשורה:{" "}
                      {lineFiles.map((a) => (
                        <a key={a.id} href={fileUrl(a.key, a.name)} className="ml-2 underline" dir="ltr">
                          {a.name}
                        </a>
                      ))}
                    </p>
                  )}
                </div>
              </div>
              <fieldset disabled={canceled} className="flex flex-wrap items-end gap-3 border-t bg-neutral-50 p-3 text-sm">
                <Field label="כמות ערכות">
                  <input
                    type="number"
                    min={1}
                    className={cx(inputCls, "w-24")}
                    value={l.quantity}
                    onChange={(e) => setItem(l.id, { quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
                  />
                </Field>
                <div className="text-xs text-neutral-500">
                  לפני הנחה {ils(l.unit_price_before_discount)}
                  {l.discount_percent > 0 && ` · הנחה ${l.discount_percent}%`}
                </div>
                <Field label="מחיר ליחידה">
                  <MoneyInput
                    value={l.unit_price_after_discount}
                    onChange={(v) => setItem(l.id, { unit_price_after_discount: v ?? 0 })}
                    ariaLabel="מחיר ליחידה"
                    className="w-28"
                  />
                </Field>
                <ChargesEditor label="חיובים חד־פעמיים בשורה" charges={l.extra_charges} onChange={(c) => setItem(l.id, { extra_charges: c })} />
                <span className="mr-auto text-base font-semibold">
                  {ils(l.unit_price_after_discount * l.quantity + l.extra_charges.reduce((s, c) => s + c.amount, 0))}
                </span>
              </fieldset>
            </article>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border bg-white p-4">
          <h2 className="mb-3 font-semibold">סכומים</h2>
          <fieldset disabled={canceled} className="space-y-3 text-sm">
            <ChargesEditor label="תוספות להזמנה" charges={draft.extra_charges} onChange={(c) => set({ extra_charges: c })} />
            <Field label="משלוח" hint="ריק = טרם נקבע (הסכום אינו סופי)">
              <MoneyInput value={draft.shipping_price} allowNull onChange={(v) => set({ shipping_price: v })} ariaLabel="מחיר משלוח" className="w-32" />
            </Field>
          </fieldset>
          <dl className="mt-4 space-y-1 border-t pt-3 text-sm">
            <Row k="ערכות ותוספות בשורות" v={ils(preview.subtotal)} />
            {preview.discount > 0 && <Row k="מתוכן הנחות כמות" v={`−${ils(preview.discount)}`} />}
            {draft.extra_charges.length > 0 && <Row k="תוספות להזמנה" v={ils(draft.extra_charges.reduce((s, c) => s + c.amount, 0))} />}
            <Row k="משלוח" v={draft.shipping_price === null ? "טרם נקבע" : ils(draft.shipping_price)} />
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <dt>{draft.shipping_price === null ? "סה״כ (לא סופי)" : "סה״כ"}</dt>
              <dd>{ils(preview.total)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-neutral-500">תשלומים ויתרה יתווספו בשלב 5.</p>
        </div>

        <div className="rounded-lg border bg-white p-4">
          <h2 className="mb-3 font-semibold">קבצים</h2>
          {order.attachments.length === 0 && <p className="text-sm text-neutral-500">אין קבצים.</p>}
          <ul className="space-y-2 text-sm">
            {order.attachments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded border p-2">
                <a href={fileUrl(a.key, a.name)} className="min-w-0 flex-1 truncate underline" dir="ltr">
                  {a.name}
                </a>
                <span className="text-xs text-neutral-500">
                  {a.uploaded_by === "customer" ? "לקוח" : "פנימי"} · {(a.size / 1024).toFixed(0)}KB
                  {a.item_id && ` · שורה ${order.items.findIndex((l) => l.id === a.item_id) + 1}`}
                </span>
                <select
                  aria-label={`אישור גרפיקה ל${a.name}`}
                  className={cx(inputCls, "w-auto py-0.5 text-xs")}
                  value={a.approval ?? ""}
                  onChange={(e) => void approve(a.id, e.target.value)}
                >
                  <option value="">ללא אישור</option>
                  <option value="pending">ממתין לאישור</option>
                  <option value="approved">אושר</option>
                  <option value="rejected">נדחה</option>
                </select>
              </li>
            ))}
          </ul>
          <UploadBox items={order.items} onUpload={upload} />
        </div>
      </section>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">היסטוריה</h2>
        <ol className="space-y-1 text-sm">
          {[...order.status_history].reverse().map((h, i) => (
            <li key={i} className="flex flex-wrap gap-2">
              <span className="text-neutral-500">{fmtDateTime(h.at)}</span>
              <span>
                {h.kind === "status" && `סטטוס: ${statusLabel(h.from ?? "")} ← ${statusLabel(h.to ?? "")}`}
                {h.kind === "created" && "נוצרה"}
                {h.kind === "edit" && "עדכון"}
                {h.kind === "note" && "הערה"}
                {h.note && ` · ${h.note}`}
              </span>
            </li>
          ))}
        </ol>
        <NoteBox onAdd={addNote} />
      </section>

      {dirty && (
        <div className="no-print sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t bg-white p-3 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] md:-mx-6">
          <span className="text-sm font-medium">יש שינויים שלא נשמרו</span>
          {locked && (
            <input
              id="change-note"
              className={cx(inputCls, "w-auto flex-1")}
              placeholder="סיבת השינוי (חובה בהזמנה מאושרת)"
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
            />
          )}
          <Button onClick={save} disabled={busy}>
            שמירה
          </Button>
          <Button variant="ghost" onClick={() => setDraft(draftOf(order))}>
            ביטול שינויים
          </Button>
          {locked && <span className="w-full text-xs text-neutral-500">שינוי שדורש את הסכמת הלקוח: יש לעדכן אותו.</span>}
        </div>
      )}
      <p className="hidden text-xs print:block">הודפס {fmtDate(new Date().toISOString())}</p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-neutral-600">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function ChargesEditor({ label, charges, onChange }: { label: string; charges: OrderCharge[]; onChange: (c: OrderCharge[]) => void }) {
  return (
    <div className="text-sm" role="group" aria-label={label}>
      <p className="mb-1 font-medium text-neutral-700">{label}</p>
      <ul className="space-y-1">
        {charges.map((c, i) => (
          <li key={i} className="flex items-center gap-2">
            <input
              aria-label="תיאור החיוב"
              className={cx(inputCls, "w-40")}
              value={c.label}
              onChange={(e) => onChange(charges.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
            />
            <MoneyInput value={c.amount} onChange={(v) => onChange(charges.map((x, j) => (j === i ? { ...x, amount: v ?? 0 } : x)))} ariaLabel="סכום" className="w-24" />
            <button type="button" className="text-xs text-red-700 underline" onClick={() => onChange(charges.filter((_, j) => j !== i))}>
              הסרה
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="mt-1 text-xs underline" onClick={() => onChange([...charges, { label: "", amount: 0 }])}>
        + חיוב
      </button>
    </div>
  );
}

function UploadBox({ items, onUpload }: { items: OrderItem[]; onUpload: (f: File, itemId: string | null) => Promise<void> }) {
  const [item, setItem] = useState("");
  return (
    <div className="no-print mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
      <select aria-label="שיוך הקובץ" className={cx(inputCls, "w-auto")} value={item} onChange={(e) => setItem(e.target.value)}>
        <option value="">לכל ההזמנה</option>
        {items.map((l, i) => (
          <option key={l.id} value={l.id}>
            שורה {i + 1}: {l.kit_name}
          </option>
        ))}
      </select>
      <label className="cursor-pointer rounded-md border px-3 py-1.5 hover:bg-neutral-50">
        העלאת קובץ פנימי (הדמיה, גרפיקה)
        <input
          type="file"
          className="sr-only"
          value=""
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onUpload(f, item || null);
          }}
        />
      </label>
    </div>
  );
}

function NoteBox({ onAdd }: { onAdd: (n: string) => Promise<void> }) {
  const [v, setV] = useState("");
  return (
    <form
      className="no-print mt-3 flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!v.trim()) return;
        await onAdd(v.trim());
        setV("");
      }}
    >
      <input className={inputCls} placeholder="הוספת הערה להיסטוריה (שיחה, אישור לקוח…)" value={v} onChange={(e) => setV(e.target.value)} />
      <Button type="submit" variant="secondary">
        הוספה
      </Button>
    </form>
  );
}

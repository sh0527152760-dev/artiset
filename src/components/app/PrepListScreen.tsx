"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { prepList } from "@/lib/orders";
import { api, describeError } from "@/components/admin/api";
import { Button, ErrorBox, Loading, Thumb } from "@/components/admin/ui";
import { fmtDate, type Order } from "./common";

/**
 * §8.4 prep list: quantity per kit × kits, merged across lines; sizes, general colors,
 * models/prints and tassel bases stay separate. Print/export from the order only.
 */
export function PrepListScreen({ id }: { id: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Order>(`/api/app/orders/${id}`).then(setOrder).catch((e) => setError(describeError(e)));
  }, [id]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!order) return <Loading />;
  const rows = prepList(order.items);
  const csv = () => {
    const head = ["רכיב", "סוג", "מידה", "צבע", "צבע בסיס", "טקסט", "כמות", "ערכות"];
    const body = rows.map((r) => [
      r.name,
      r.type_name,
      r.size_label ?? "",
      (r.color_names ?? []).join(" "),
      r.base_color_name ?? (r.base_needs_decision ? "לא נקבע" : ""),
      r.text ?? "",
      String(r.quantity),
      r.uses.map((u) => `${u.kit_name} (${u.quantity})`).join("; "),
    ]);
    const text = [head, ...body].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `prep-${order.order_number}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div>
      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        <Link href={`/app/orders/${id}`} className="text-xs text-neutral-500 underline">
          ← להזמנה
        </Link>
        <span className="flex-1" />
        <Link href={`/app/purchasing?import=${id}`}>
          <Button variant="secondary">הוספת רכיבים לרכש</Button>
        </Link>
        <Button variant="secondary" onClick={csv}>
          ייצוא CSV
        </Button>
        <Button onClick={() => window.print()}>הדפסה</Button>
      </div>
      <h1 className="text-2xl font-semibold">רשימת הכנה · הזמנה {order.order_number}</h1>
      <p className="mb-4 text-sm text-neutral-600">
        {order.customer_name}
        {order.organization && ` · ${order.organization}`} · יעד {fmtDate(order.confirmed_delivery_date ?? order.target_date)} ·{" "}
        {order.items.reduce((s, l) => s + l.quantity, 0)} ערכות
      </p>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
            <tr>
              <th className="p-2">✓</th>
              <th className="p-2">רכיב</th>
              <th className="p-2">מידה</th>
              <th className="p-2">צבע / בסיס</th>
              <th className="p-2">כמות</th>
              <th className="p-2">בערכות</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t align-top">
                <td className="p-2">
                  <span className="inline-block h-4 w-4 border border-neutral-400" aria-hidden />
                </td>
                <td className="p-2">
                  <span className="flex items-center gap-2">
                    <Thumb image={r.image} alt={r.name} size={36} />
                    <span>
                      {r.name}
                      <span className="block text-xs text-neutral-500">{r.type_name}</span>
                      {r.text && <span className="block text-xs">״{r.text}״</span>}
                    </span>
                  </span>
                </td>
                <td className="p-2">{r.size_label ?? "—"}</td>
                <td className="p-2">
                  {r.color_names?.join(", ") ?? "—"}
                  {r.base_color_name && <span className="block text-xs">בסיס {r.base_color_name}</span>}
                  {r.base_needs_decision && <span className="block text-xs font-semibold text-amber-700">בסיס לא נקבע</span>}
                </td>
                <td className="p-2 text-lg font-semibold">{r.quantity}</td>
                <td className="p-2 text-xs text-neutral-600">
                  {r.uses.map((u, i) => (
                    <span key={i} className="block">
                      {u.kit_name}: {u.quantity}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {order.items.some((l) => l.personalization.length) && (
        <section className="mt-6">
          <h2 className="mb-2 font-semibold">התאמות אישיות והדפסות</h2>
          <ul className="space-y-2 text-sm">
            {order.items.map((l, i) =>
              l.personalization.length ? (
                <li key={l.id} className="rounded border bg-white p-2">
                  <strong>
                    {i + 1}. {l.kit_name} × {l.quantity}
                  </strong>
                  {l.personalization.map((p) => (
                    <span key={p.field_id} className="block">
                      {p.label}: {p.value}
                    </span>
                  ))}
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}
    </div>
  );
}

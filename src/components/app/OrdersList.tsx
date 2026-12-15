"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ORDER_STATUSES } from "@/lib/orders";
import { api, describeError } from "@/components/admin/api";
import { Button, Empty, ErrorBox, Loading, PageHeader, cx, ils, inputCls } from "@/components/admin/ui";
import { DueDate, StatusBadge, fmtDate, type OrderListRow } from "./common";

const OPEN = "new,in_progress,approved,preparing,ready";

/** §8.2 orders list: search, status and date filters, sort by target date. */
export function OrdersList() {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [status, setStatus] = useState(sp.get("status") ?? OPEN);
  const [from, setFrom] = useState(sp.get("from") ?? "");
  const [to, setTo] = useState(sp.get("to") ?? "");
  const [sort, setSort] = useState<"target" | "created">((sp.get("sort") as "created") ?? "target");
  const [rows, setRows] = useState<OrderListRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("sort", sort);
    const t = setTimeout(() => {
      router.replace(`/app/orders?${params}`, { scroll: false });
      api<OrderListRow[]>(`/api/app/orders?${params}`)
        .then((r) => {
          setRows(r);
          setError(null);
        })
        .catch((e) => setError(describeError(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [q, status, from, to, sort, router]);

  const selected = new Set(status.split(",").filter(Boolean));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setStatus([...next].join(","));
  };

  return (
    <div>
      <PageHeader title="הזמנות">
        <Link href="/app/orders/new">
          <Button>+ הזמנה ידנית</Button>
        </Link>
      </PageHeader>

      <div className="mb-4 space-y-3 rounded-lg border bg-white p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-56 flex-1 text-sm">
            <span className="mb-1 block text-neutral-600">חיפוש</span>
            <input className={inputCls} placeholder="מספר הזמנה, שם, מוסד, טלפון או מייל" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-neutral-600">יעד מ־</span>
            <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-neutral-600">עד</span>
            <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-neutral-600">מיון</span>
            <select className={inputCls} value={sort} onChange={(e) => setSort(e.target.value as "target")}>
              <option value="target">לפי תאריך יעד</option>
              <option value="created">חדשות קודם</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-sm" role="group" aria-label="סינון לפי סטטוס">
          {ORDER_STATUSES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={selected.has(s.id)}
              onClick={() => toggle(s.id)}
              className={cx("rounded-full border px-3 py-1", selected.has(s.id) ? "border-neutral-800 bg-neutral-800 text-white" : "bg-white")}
            >
              {s.label}
            </button>
          ))}
          <button type="button" className="mr-2 text-xs underline" onClick={() => setStatus(OPEN)}>
            פתוחות
          </button>
          <button type="button" className="text-xs underline" onClick={() => setStatus("")}>
            הכל
          </button>
        </div>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}
      {!rows && !error && <Loading />}
      {rows && rows.length === 0 && <Empty>אין הזמנות שמתאימות לסינון.</Empty>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
              <tr>
                <th className="p-2">מספר</th>
                <th className="p-2">לקוח / מוסד</th>
                <th className="p-2">התקבלה</th>
                <th className="p-2">יעד</th>
                <th className="p-2">ערכות</th>
                <th className="p-2">סכום</th>
                <th className="p-2">סטטוס</th>
                <th className="p-2">מקור</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="border-t hover:bg-neutral-50">
                  <td className="p-2 font-medium">
                    <Link href={`/app/orders/${o.id}`} className="underline">
                      {o.order_number}
                    </Link>
                  </td>
                  <td className="p-2">
                    {o.customer_name}
                    {o.organization && <span className="block text-xs text-neutral-500">{o.organization}</span>}
                  </td>
                  <td className="p-2">{fmtDate(o.created_at)}</td>
                  <td className="p-2">
                    <DueDate date={o.confirmed_delivery_date ?? o.target_date} status={o.status} />
                    {o.confirmed_delivery_date && <span className="block text-xs text-emerald-700">מאושר</span>}
                  </td>
                  <td className="p-2">{o.kits}</td>
                  <td className="p-2">
                    {ils(o.total)}
                    {!o.is_final && <span className="block text-xs text-amber-700">לא סופי</span>}
                  </td>
                  <td className="p-2">
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="p-2 text-xs text-neutral-500">{o.source === "website" ? "אתר" : "ידנית"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-neutral-500">יתרות תשלום יוצגו עם מודול התשלומים (שלב 5).</p>
    </div>
  );
}

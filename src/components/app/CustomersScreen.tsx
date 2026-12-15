"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Empty, ErrorBox, Loading, PageHeader, ils, inputCls } from "@/components/admin/ui";
import { fmtDate } from "./common";

type Customer = {
  key: string;
  customer_name: string;
  organization: string;
  email: string;
  phone: string;
  orders: number;
  total: number;
  last_order_at: string;
  last_order_id: string;
};

/** §8.5 customers derived from orders (no separate customer database). */
export function CustomersScreen() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      api<Customer[]>(`/api/app/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`)
        .then((r) => {
          setRows(r);
          setError(null);
        })
        .catch((e) => setError(describeError(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div>
      <PageHeader title="לקוחות" />
      <p className="mb-3 text-sm text-neutral-500">הרשימה נבנית מההזמנות, לפי מייל. לקוחות לא מאוחדים לפי שם מוסד בלבד.</p>
      <input className={`${inputCls} mb-4 max-w-md`} placeholder="חיפוש לפי שם, מוסד, טלפון או מייל" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <ErrorBox>{error}</ErrorBox>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty>לא נמצאו לקוחות.</Empty>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
              <tr>
                <th className="p-2">לקוח</th>
                <th className="p-2">יצירת קשר</th>
                <th className="p-2">הזמנות</th>
                <th className="p-2">סכום הזמנות</th>
                <th className="p-2">אחרונה</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.key} className="border-t">
                  <td className="p-2">
                    {c.customer_name}
                    {c.organization && <span className="block text-xs text-neutral-500">{c.organization}</span>}
                  </td>
                  <td className="p-2" dir="ltr">
                    <span className="block text-right">{c.email}</span>
                    <span className="block text-right text-xs text-neutral-500">{c.phone}</span>
                  </td>
                  <td className="p-2">
                    <Link className="underline" href={`/app/orders?status=&q=${encodeURIComponent(c.email || c.customer_name)}&sort=created`}>
                      {c.orders}
                    </Link>
                  </td>
                  <td className="p-2">{ils(c.total)}</td>
                  <td className="p-2">
                    <Link className="underline" href={`/app/orders/${c.last_order_id}`}>
                      {fmtDate(c.last_order_at)}
                    </Link>
                  </td>
                  <td className="p-2">
                    <Link className="text-xs underline" href={`/app/orders/new?from=${c.last_order_id}`}>
                      הזמנה חדשה ללקוח
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

"use client";

import { statusLabel } from "@/lib/orders";
import { cx } from "@/components/admin/ui";
import type { OrderRow } from "@/server/services/orders";

export type Order = Omit<OrderRow, "created_at" | "updated_at"> & { created_at: string; updated_at: string };
export type OrderListRow = {
  id: string;
  order_number: string;
  source: "website" | "manual";
  customer_name: string;
  organization: string;
  email: string;
  phone: string;
  created_at: string;
  target_date: string;
  confirmed_delivery_date: string | null;
  kits: number;
  total: number;
  is_final: boolean;
  status: string;
};

export const fmtDate = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
export const fmtDateTime = (d: string) =>
  new Date(d).toLocaleString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const STATUS_COLORS: Record<string, string> = {
  new: "bg-brand-pink text-brand-ink",
  in_progress: "bg-amber-100 text-amber-900",
  approved: "bg-sky-100 text-sky-900",
  preparing: "bg-violet-100 text-violet-900",
  ready: "bg-emerald-100 text-emerald-900",
  delivered: "bg-neutral-200 text-neutral-700",
  canceled: "bg-neutral-100 text-neutral-500 line-through",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={cx("inline-block rounded px-2 py-0.5 text-xs font-medium", STATUS_COLORS[status])}>{statusLabel(status)}</span>;
}

/** Target date with an overdue / soon marker for open orders. */
export function DueDate({ date, status }: { date: string; status: string }) {
  const open = !["delivered", "canceled"].includes(status);
  const t = today();
  const late = open && date < t;
  const soon = open && !late && date <= addDays(t, 7);
  return (
    <span className={cx(late && "font-semibold text-red-700", soon && "font-semibold text-amber-700")}>
      {fmtDate(date)}
      {late && " · באיחור"}
      {soon && " · קרוב"}
    </span>
  );
}

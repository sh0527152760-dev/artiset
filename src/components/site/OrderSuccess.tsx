"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ils } from "./media";

const SUCCESS_KEY = "artiset_order_success_v1";

type Success = {
  order_number: string;
  customer_name: string;
  email: string;
  summary: { items: { kit_name: string; quantity: number; line_total: number }[]; total: number; is_final: boolean; target_date: string };
};

/**
 * §5.7 confirmation. Shown only from the server's answer after the order was stored;
 * without one there is no success message at all.
 */
export function OrderSuccess() {
  const [data, setData] = useState<Success | null | undefined>(undefined);
  useEffect(() => {
    try {
      setData(JSON.parse(sessionStorage.getItem(SUCCESS_KEY) ?? "null"));
    } catch {
      setData(null);
    }
  }, []);
  if (data === undefined) return <p className="py-16 text-center text-sm text-neutral-500">טוען…</p>;
  if (!data)
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-brand mb-3 text-5xl"><span className="title-mark">אין בקשה להצגה</span></h1>
        <p className="mb-6 text-neutral-600">לא נמצאה כאן בקשת הזמנה שנשלחה. אם שלחתם בקשה, מספר ההזמנה מופיע במייל האישור.</p>
        <Link href="/order" className="btn btn-ghost">
          להזמנה שלי
        </Link>
      </div>
    );
  const date = data.summary.target_date.split("-").reverse().join("/");
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="frame bg-white p-6 sm:p-8">
        <p className="mb-2 text-sm text-neutral-500">הבקשה התקבלה</p>
        <h1 className="font-brand mb-4 text-5xl"><span className="title-mark">תודה, {data.customer_name}</span></h1>
        <p className="mb-6 text-lg">
          מספר ההזמנה: <strong className="bg-brand-pink px-2">{data.order_number}</strong>
        </p>
        <ul className="mb-4 divide-y border-y text-sm">
          {data.summary.items.map((l, i) => (
            <li key={i} className="flex justify-between py-2">
              <span>
                {l.kit_name} × {l.quantity}
              </span>
              <span>{ils(l.line_total)}</span>
            </li>
          ))}
        </ul>
        <p className="mb-6 flex justify-between font-semibold">
          <span>{data.summary.is_final ? "סה״כ" : "סכום ביניים (המשלוח ייקבע בהמשך)"}</span>
          <span>{ils(data.summary.total)}</span>
        </p>
        <h2 className="mb-2 font-semibold">מה קורה עכשיו?</h2>
        <ul className="list-disc space-y-1 pr-5 text-sm text-neutral-700">
          <li>אישור עם פרטי הבקשה יישלח למייל {data.email}.</li>
          <li>נעבור על הבקשה ונחזור אליכם לאישור ההזמנה, המחיר ומועד האספקה.</li>
          <li>תאריך היעד שביקשתם ({date}) עדיין אינו מאושר.</li>
        </ul>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn btn-ghost">
            לדף הבית
          </Link>
        </div>
      </div>
    </div>
  );
}

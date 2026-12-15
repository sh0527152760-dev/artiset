import Link from "next/link";

const CARDS = [
  { href: "/admin/pools", title: "מאגרים", text: "משטחים, מדבקות, לולאות, גדילים, משפטים ועוד. העלאה מרוכזת ומידות." },
  { href: "/admin/kit-types", title: "סוגי ערכות", text: "אילו בחירות מוצגות בכל סוג יצירה, חובה/רשות, כמויות ותנאי התאמה." },
  { href: "/admin/ready-kits", title: "ערכות מוכנות", text: "הרכבות מוכנות, שכפול וסדרות, טיוטה ופרסום." },
  { href: "/admin/tags", title: "תגיות", text: "תגיות לסינון ורשימת הצבעים המרכזית." },
  { href: "/admin/pricing", title: "תמחור והנחות", text: "מדרגות הנחה, אפשרויות משלוח ותוספות." },
];

export default function AdminHome() {
  return (
    <div>
      <h1 className="mb-1 text-xl font-semibold">ניהול האתר</h1>
      <p className="mb-6 text-sm text-neutral-500">סביבת פיתוח. מחירים והגדרות כאן הם נתוני פיתוח בלבד עד לאישור.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((c) => (
          <Link key={c.href} href={c.href} className="rounded-lg border bg-white p-4 hover:shadow-sm">
            <h2 className="font-semibold">{c.title}</h2>
            <p className="mt-1 text-sm text-neutral-600">{c.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

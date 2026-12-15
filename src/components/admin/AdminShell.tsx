"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api } from "./api";
import { ToastProvider, cx } from "./ui";

const NAV = [
  {
    title: "ניהול העסק",
    items: [
      { href: "/app/orders", label: "הזמנות" },
      { href: "/app/purchasing", label: "רכש" },
      { href: "/app/customers", label: "לקוחות" },
      { href: "/app/settings", label: "הגדרות הזמנות" },
    ],
  },
  {
    title: "ניהול האתר",
    items: [
      { href: "/admin/pools", label: "מאגרים" },
      { href: "/admin/kit-types", label: "סוגי ערכות" },
      { href: "/admin/ready-kits", label: "ערכות מוכנות" },
      { href: "/admin/tags", label: "תגיות" },
      { href: "/admin/pricing", label: "תמחור והנחות" },
      { href: "/admin/content", label: "תוכן האתר" },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <ToastProvider>
      <div className="min-h-screen md:flex">
        <header className="no-print flex items-center justify-between border-b bg-white px-4 py-2 md:hidden">
          <Image src="/brand/logo-framed.png" alt="ARTISET" width={110} height={36} />
          <button className="rounded border px-2 py-1 text-sm" onClick={() => setOpen(!open)} aria-expanded={open}>
            תפריט
          </button>
        </header>
        <nav
          aria-label="ניהול"
          className={cx("no-print w-full shrink-0 border-l bg-white md:block md:min-h-screen md:w-56", open ? "block" : "hidden")}
        >
          <Link href="/admin" className="hidden p-4 md:block">
            <Image src="/brand/logo-framed.png" alt="ARTISET" width={150} height={48} />
          </Link>
          {NAV.map((g) => (
            <div key={g.title} className="mb-4">
              <p className="px-4 pb-2 text-xs text-neutral-400">{g.title}</p>
              <ul className="space-y-0.5 px-2">
                {g.items.map((n) => (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      onClick={() => setOpen(false)}
                      className={cx(
                        "block rounded-md px-3 py-2 text-sm",
                        path.startsWith(n.href) ? "bg-brand-pink/40 font-semibold" : "hover:bg-neutral-100",
                      )}
                    >
                      {n.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="mt-6 border-t px-4 py-3">
            <button
              className="text-sm text-neutral-500 hover:underline"
              onClick={async () => {
                await api("/api/admin/logout", { method: "POST" });
                window.location.href = "/admin/login";
              }}
            >
              יציאה
            </button>
          </div>
        </nav>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </ToastProvider>
  );
}

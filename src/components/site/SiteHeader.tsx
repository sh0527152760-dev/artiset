"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CartLink } from "./CartLink";

export function SiteHeader({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="no-print sticky top-0 z-40 border-b-2 border-brand-ink bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link href="/" aria-label="ARTISET דף הבית" className="shrink-0 transition duration-300 hover:-rotate-2 hover:scale-105">
          <Image src="/brand/logo.svg" alt="ARTISET ארטיסט" width={132} height={42} priority />
        </Link>
        <nav aria-label="ניווט ראשי" className="hidden flex-1 md:block">
          <ul className="flex gap-2">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={path === l.href ? "page" : undefined}
                  className={`link-u mx-3 py-1 text-[15px] hover:text-brand-ink ${path === l.href ? "font-semibold text-brand-ink" : "text-neutral-700"}`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mr-auto flex items-center gap-2 md:mr-0">
          <CartLink />
          <button className="btn btn-sm btn-ghost md:hidden" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
            תפריט
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="ניווט ראשי" className="band-pink border-t-2 border-brand-ink px-4 pb-3 md:hidden">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} onClick={() => setOpen(false)} className="font-brand block py-2 text-xl">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

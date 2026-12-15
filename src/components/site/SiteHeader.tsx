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
    <header className="no-print sticky top-0 z-40 border-b border-brand-ink/15 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link href="/" aria-label="ARTISET דף הבית" className="shrink-0">
          <Image src="/brand/logo.svg" alt="ARTISET ארטיסט" width={132} height={42} priority />
        </Link>
        <nav aria-label="ניווט ראשי" className="hidden flex-1 md:block">
          <ul className="flex gap-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={path === l.href ? "page" : undefined}
                  className={`px-3 py-2 text-sm hover:text-brand-ink ${path === l.href ? "font-semibold text-brand-ink underline decoration-brand-pink decoration-4 underline-offset-8" : "text-neutral-600"}`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mr-auto flex items-center gap-2 md:mr-0">
          <CartLink />
          <button className="frame-thin px-2 py-1.5 text-sm md:hidden" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
            תפריט
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="ניווט ראשי" className="border-t px-4 pb-3 md:hidden">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} onClick={() => setOpen(false)} className="block py-2 text-sm">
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

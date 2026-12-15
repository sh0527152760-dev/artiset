"use client";

import Link from "next/link";
import { useCart } from "./cart";

export function CartLink() {
  const { lines } = useCart();
  const n = lines.length;
  return (
    <Link href="/order" className="frame-thin relative px-3 py-1.5 text-sm hover:bg-brand-pink/40">
      ההזמנה שלי
      {n > 0 && (
        <span className="absolute -left-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-pink px-1 text-xs text-brand-ink" aria-label={`${n} שורות`}>
          {n}
        </span>
      )}
    </Link>
  );
}

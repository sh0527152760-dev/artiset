"use client";

import Link from "next/link";
import { useCart } from "./cart";

export function CartLink() {
  const { lines } = useCart();
  const n = lines.length;
  return (
    <Link href="/order" className="btn btn-sm btn-pink relative">
      ההזמנה שלי
      {n > 0 && (
        <span className="absolute -left-2 -top-2 flex h-5 min-w-5 animate-bounce items-center justify-center rounded-full bg-brand-ink px-1 text-xs text-white motion-reduce:animate-none" aria-label={`${n} שורות`}>
          {n}
        </span>
      )}
    </Link>
  );
}

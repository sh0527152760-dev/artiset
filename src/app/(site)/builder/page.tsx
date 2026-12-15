import type { Metadata } from "next";
import { Suspense } from "react";
import { BuilderScreen } from "@/components/site/BuilderScreen";

export const metadata: Metadata = { title: "הרכבה אישית | ARTISET" };

export default function BuilderPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Suspense fallback={<p className="py-10 text-center text-sm text-neutral-500">טוען…</p>}>
        <BuilderScreen />
      </Suspense>
    </div>
  );
}

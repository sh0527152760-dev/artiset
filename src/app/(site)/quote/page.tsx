import type { Metadata } from "next";
import { QuoteScreen } from "@/components/site/QuoteScreen";

export const metadata: Metadata = { title: "הצעת מחיר | ARTISET", robots: { index: false } };

export default function QuotePage() {
  return <QuoteScreen />;
}

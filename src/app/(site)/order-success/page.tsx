import type { Metadata } from "next";
import { OrderSuccess } from "@/components/site/OrderSuccess";

export const metadata: Metadata = { title: "הבקשה התקבלה | ARTISET" };

export default function Page() {
  return <OrderSuccess />;
}

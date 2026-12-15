import type { Metadata } from "next";
import { OrderScreen } from "@/components/site/OrderScreen";

export const metadata: Metadata = { title: "ההזמנה שלי | ARTISET" };

export default function OrderPage() {
  return <OrderScreen ordersOpen={process.env.ORDERS_ENABLED === "true"} />;
}

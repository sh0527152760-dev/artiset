import { Suspense } from "react";
import { OrdersList } from "@/components/app/OrdersList";

export default function Page() {
  return (
    <Suspense>
      <OrdersList />
    </Suspense>
  );
}

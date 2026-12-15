import { Suspense } from "react";
import { PurchasingScreen } from "@/components/app/PurchasingScreen";

export default function Page() {
  return (
    <Suspense>
      <PurchasingScreen />
    </Suspense>
  );
}

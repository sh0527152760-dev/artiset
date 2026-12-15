import { Suspense } from "react";
import { ManualOrder } from "@/components/app/ManualOrder";

export default function Page() {
  return (
    <Suspense>
      <ManualOrder />
    </Suspense>
  );
}

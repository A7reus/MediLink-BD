import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersScreen } from "@/features/patient/orders/OrdersScreen";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return (
    <Suspense>
      <OrdersScreen />
    </Suspense>
  );
}

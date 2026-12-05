import type { Metadata } from "next";
import { Suspense } from "react";
import { OrdersScreen } from "@/features/pharmacy/orders/OrdersScreen";

export const metadata: Metadata = { title: "Online orders" };

export default function Page() {
  return (
    <Suspense>
      <OrdersScreen />
    </Suspense>
  );
}

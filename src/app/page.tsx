import { Suspense } from "react";
import { QuickHomeClient } from "@/components/quick/QuickHomeClient";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <QuickHomeClient />
    </Suspense>
  );
}

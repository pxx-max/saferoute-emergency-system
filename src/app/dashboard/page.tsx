import React, { Suspense } from "react";
import DashboardApp from "@/components/DashboardApp";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0D10] font-mono text-xs text-gray-400">
          Loading SafeRoute Command Center...
        </div>
      }
    >
      <DashboardApp />
    </Suspense>
  );
}

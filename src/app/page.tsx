import { Suspense } from "react";
import { BentoHub } from "@/components/BentoHub";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-[#27272a] dark:bg-[#18181b]" />
      }
    >
      <BentoHub />
    </Suspense>
  );
}

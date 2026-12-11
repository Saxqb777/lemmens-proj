import { Suspense } from "react";
import { BottomNav } from "@/components/BottomNav";
import { InboxWatcher } from "@/components/InboxWatcher";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="mx-auto min-h-dvh max-w-md pb-28">{children}</div>
      <Suspense fallback={null}>
        <BottomNav />
        <InboxWatcher />
      </Suspense>
    </>
  );
}

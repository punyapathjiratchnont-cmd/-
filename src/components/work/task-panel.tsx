"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { PAGE, TEXT } from "@/lib/th";

const QUERY = "(min-width: 640px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** แผงรายละเอียดงาน: คอม = ด้านขวา (D1), มือถือ = เลื่อนขึ้นจากล่าง (M2) ปิดด้วย Esc / แตะนอกแผง / ปัดลง */
export function TaskPanel({ children }: { children: ReactNode }) {
  const router = useRouter();
  const desktop = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => true);
  return (
    <Sheet open onOpenChange={(open) => !open && router.back()}>
      <SheetContent
        side={desktop ? "right" : "bottom"}
        className={
          desktop
            ? "w-full gap-0 overflow-y-auto border-line bg-app p-6 sm:max-w-[420px]"
            : "max-h-[92dvh] gap-0 overflow-y-auto rounded-t-3xl border-line bg-app px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))]"
        }
      >
        {desktop ? null : <span aria-hidden="true" className="mx-auto mb-3 h-1.5 w-10 shrink-0 rounded-full bg-line" />}
        <SheetTitle className="sr-only">{PAGE.task.title}</SheetTitle>
        <SheetDescription className="sr-only">{TEXT.closePanel}</SheetDescription>
        <div className="flex flex-col gap-[18px]">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

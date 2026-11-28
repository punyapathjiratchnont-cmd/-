"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ACTION, NOTICE } from "@/lib/th";

/** หน้าแจ้งสถานะ (ไม่พบหน้า / เกิดข้อผิดพลาด) */
export function Notice({ kind, onRetry }: { kind: "notFound" | "error"; onRetry?: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 py-10">
      <h1 className="text-[30px] font-bold leading-[44px]">{NOTICE[kind].title}</h1>
      <p className="text-sm text-ink-2">{NOTICE[kind].body}</p>
      <div className="flex flex-wrap gap-2">
        {onRetry ? <Button type="button" onClick={onRetry}>{ACTION.retry}</Button> : null}
        <Button asChild variant={onRetry ? "secondary" : "default"}>
          <Link href="/my">{NOTICE.home}</Link>
        </Button>
      </div>
    </div>
  );
}

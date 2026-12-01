"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-app px-4 py-12 text-center text-ink">
      <div className="ui-fade-up flex max-w-md flex-col items-center gap-4 rounded-3xl border border-line bg-surface p-8 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="Calender" className="size-16 rounded-2xl shadow-xs" />
        <p className="text-xs font-bold uppercase tracking-widest text-danger">เกิดข้อผิดพลาด</p>
        <h1 className="text-2xl font-bold">มีบางอย่างสะดุดชั่วคราว</h1>
        <p className="text-sm text-ink-2">ลองกดโหลดหน้านี้อีกครั้ง หรือกลับไปที่หน้าแรกครับ</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl bg-brand px-5 text-sm font-semibold text-on-brand transition hover:opacity-90"
          >
            ลองใหม่อีกครั้ง
          </button>
          <Link
            href="/my"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink transition hover:bg-subtle"
          >
            กลับหน้าปฏิทิน
          </Link>
        </div>
      </div>
    </main>
  );
}

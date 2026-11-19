"use client";

import Link from "next/link";
import { useT } from "@/hooks/use-settings";

/** หน้าแจ้งสถานะเต็มจอ (ไม่พบหน้า / เกิดข้อผิดพลาด) ใช้สี/ฟอนต์/ภาษาเดียวกับทั้งเว็บ */
export function Notice({ kind, onRetry }: { kind: "notFound" | "error"; onRetry?: () => void }) {
  const t = useT();
  const key = kind === "notFound" ? "err.notFound" : "err.error";
  const button =
    "flex min-h-12 items-center rounded-full px-8 text-lg font-medium transition-colors";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-6 py-10">
      <h1 className="font-display text-6xl lowercase leading-tight sm:text-8xl">
        {t(`${key}.title` as "err.notFound.title")}
      </h1>
      <p className="text-lg leading-8 opacity-80">{t(`${key}.body` as "err.notFound.body")}</p>
      <div className="flex flex-wrap gap-3">
        {onRetry ? (
          <button type="button" onClick={onRetry} className={`${button} bg-indigo text-cream hover:opacity-85`}>
            {t("err.retry")}
          </button>
        ) : null}
        <Link
          href="/"
          className={`${button} ${onRetry ? "border-2 border-indigo hover:bg-indigo hover:text-cream" : "bg-indigo text-cream hover:opacity-85"}`}
        >
          {t("err.home")}
        </Link>
      </div>
    </div>
  );
}

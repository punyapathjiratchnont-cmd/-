"use client";

import { useState, type ReactNode } from "react";
import { groupClass } from "@/components/team-ui";
import { ACTION } from "@/lib/th";

const PAGE = 50;

/** รายการยาวเกิน 50 แถว: แสดงทีละ 50 แล้วกดดูเพิ่ม */
export function ShowMore({ items }: { items: ReactNode[] }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <div className={groupClass}>{items.slice(0, shown)}</div>
      {items.length > shown ? (
        <button type="button" onClick={() => setShown(shown + PAGE)} className="min-h-11 rounded-[12px] bg-surface text-sm font-semibold text-brand">
          {ACTION.showMore(items.length - shown)}
        </button>
      ) : null}
    </>
  );
}

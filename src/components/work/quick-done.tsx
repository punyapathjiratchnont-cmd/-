"use client";

import { useState, useTransition } from "react";
import { setStatus } from "@/app/work/actions";
import { ACTION } from "@/lib/th";
import { showToast } from "@/lib/toast";
import type { Status } from "@/lib/work";

/**
 * ติ๊กจบงานจากแถวด้วยแตะเดียว (มีผู้ตรวจ = ส่งตรวจ) เปลี่ยนทันทีแล้วให้ "เลิกทำ" ได้
 * บันทึกไม่สำเร็จ: ย้อนกลับและมีปุ่มลองใหม่
 */
export function QuickDone({ id, status, title, review, repeat }: { id: string; status: Status; title: string; review: boolean; repeat: boolean }) {
  const [checked, setChecked] = useState(false);
  const [, start] = useTransition();
  const target: Status = review ? "review" : "done";

  const send = (to: Status) => {
    const form = new FormData();
    form.set("id", id);
    form.set("status", to);
    return setStatus({}, form);
  };

  const run = () => {
    setChecked(true);
    start(async () => {
      const result = await send(target);
      if (result.error) {
        setChecked(false);
        showToast({ text: result.error, tone: "error", action: { label: ACTION.retry, run } });
        return;
      }
      showToast({
        text: review ? `ส่งตรวจ "${title}" แล้ว` : repeat ? `เสร็จรอบนี้ เลื่อนไปรอบถัดไปแล้ว` : `เสร็จ "${title}" แล้ว`,
        // งานทำซ้ำเลื่อนวันไปแล้ว ย้อนด้วยปุ่มนี้ไม่ได้
        action: repeat ? undefined : { label: ACTION.undo, run: () => void send(status) },
      });
    });
  };

  return (
    <button
      type="button"
      onClick={run}
      disabled={checked}
      aria-label={review ? `ส่งตรวจ ${title}` : `ทำเสร็จ ${title}`}
      className="flex w-11 shrink-0 items-center justify-center"
    >
      <span
        aria-hidden="true"
        className={`flex size-[22px] items-center justify-center rounded-full border-2 text-xs text-white ${checked ? "border-done bg-done" : "border-line hover:border-done"}`}
      >
        {checked ? "✓" : ""}
      </span>
    </button>
  );
}

"use client";

import { useState } from "react";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { ACTION, FIELD } from "@/lib/th";

/** ช่องแสดงลิงก์ + ปุ่มคัดลอก (คัดลอกไม่ได้ก็ยังเลือกข้อความเองได้) */
export function CopyLink({ path, base }: { path: string; base: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${base}${path}`;
  return (
    <div className="flex gap-2">
      <input readOnly value={url} aria-label={FIELD.inviteLink} onFocus={(e) => e.target.select()} className={`${inputClass} !text-[13px]`} />
      <button
        type="button"
        className={`${buttonClass} shrink-0`}
        onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true), () => setCopied(false))}
      >
        {copied ? ACTION.copied : ACTION.copy}
      </button>
    </div>
  );
}

"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { secondaryButtonClass } from "@/components/ui-classes";
import { groupClass, sectionTitleClass } from "@/components/team-ui";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { qk } from "@/lib/queries";
import { ACTION, SECTION, TEXT } from "@/lib/th";
import { showToast } from "@/lib/toast";

const logFile = (taskId: string, added: boolean, name: string) =>
  createBrowserClient(SUPABASE_URL, SUPABASE_KEY).rpc("log_attachment", { p_task_id: taskId, p_added: added, p_name: name });

export type { Attachment } from "@/lib/queries";
import type { Attachment } from "@/lib/queries";

const MAX = 10 * 1024 * 1024;
const BUCKET = "attachments";

/** ชื่อไฟล์ภาษาไทยใช้เป็น key ของ Storage ตรงๆ ไม่ได้ จึงเข้ารหัสเป็น base64url */
export function encodeName(name: string) {
  const bytes = new TextEncoder().encode(name.slice(-120));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** ชื่อไม่ซ้ำ: เวลา + ชื่อเดิมที่เข้ารหัส */
const makePath = (taskId: string, name: string) => `${taskId}/${Date.now()}_${encodeName(name)}`;

const sizeText = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** อัปโหลดตรงจากเบราว์เซอร์ไป Storage — สิทธิ์ตรวจที่ฐานข้อมูล (สมาชิกทีมของงานเท่านั้น) */
export function Attachments({ taskId, files }: { taskId: string; files: Attachment[] }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const storage = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY).storage.from(BUCKET);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    for (const file of Array.from(list)) {
      if (file.size > MAX) {
        showToast({ text: TEXT.sizeLimit(file.name), tone: "error" });
        continue;
      }
      setBusy(TEXT.uploading(file.name));
      const path = makePath(taskId, file.name);
      const { error } = await storage().upload(path, file, { contentType: file.type || undefined });
      if (!error) await logFile(taskId, true, file.name);
      if (error) showToast({ text: TEXT.uploadFailed(file.name), tone: "error", action: { label: ACTION.retry, run: () => upload(list) } });
    }
    setBusy("");
    if (input.current) input.current.value = "";
    qc.invalidateQueries({ queryKey: qk.task(taskId) });
  };

  const remove = async (file: Attachment) => {
    setBusy(TEXT.removing(file.name));
    const { error } = await storage().remove([file.path]);
    setBusy("");
    if (error) showToast({ text: TEXT.removeFailed, tone: "error" });
    else {
      await logFile(taskId, false, file.name);
      qc.invalidateQueries({ queryKey: qk.task(taskId) });
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className={sectionTitleClass}>{SECTION.attachments}</h2>
      <div className={groupClass}>
        {files.map((f) => (
          <div key={f.path} className="flex items-center gap-2 bg-surface pl-4">
            {f.url ? (
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 py-3 text-[15px] text-brand underline">
                <span className="break-all">{f.name}</span>
              </a>
            ) : (
              <span className="min-w-0 flex-1 break-all py-3 text-[15px]">{f.name}</span>
            )}
            <span className="shrink-0 text-[12px] text-ink-2">{sizeText(f.size)}</span>
            <button type="button" onClick={() => remove(f)} aria-label={TEXT.removeItem(f.name)} className="size-11 shrink-0 text-ink-3 hover:text-danger">
              ×
            </button>
          </div>
        ))}
      </div>
      <form onSubmit={(e) => e.preventDefault()}>
        <label className={`${secondaryButtonClass} w-full cursor-pointer`}>
          {busy || ACTION.attach}
          <input ref={input} type="file" multiple className="sr-only" disabled={Boolean(busy)} onChange={(e) => upload(e.target.files)} />
        </label>
      </form>
    </section>
  );
}

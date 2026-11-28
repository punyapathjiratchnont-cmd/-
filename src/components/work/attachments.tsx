"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { secondaryButtonClass } from "@/components/ui-classes";
import { groupClass, sectionTitleClass } from "@/components/team-ui";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { showToast } from "@/lib/toast";

const logFile = (taskId: string, added: boolean, name: string) =>
  createBrowserClient(SUPABASE_URL, SUPABASE_KEY).rpc("log_attachment", { p_task_id: taskId, p_added: added, p_name: name });

export type Attachment = { path: string; name: string; size: number; url: string | null };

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
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const storage = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY).storage.from(BUCKET);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    for (const file of Array.from(list)) {
      if (file.size > MAX) {
        showToast({ text: `"${file.name}" ใหญ่เกิน 10 MB`, tone: "error" });
        continue;
      }
      setBusy(`กำลังอัปโหลด ${file.name}…`);
      const path = makePath(taskId, file.name);
      const { error } = await storage().upload(path, file, { contentType: file.type || undefined });
      if (!error) await logFile(taskId, true, file.name);
      if (error) showToast({ text: `อัปโหลด "${file.name}" ไม่สำเร็จ`, tone: "error", action: { label: "ลองใหม่", run: () => upload(list) } });
    }
    setBusy("");
    if (input.current) input.current.value = "";
    router.refresh();
  };

  const remove = async (file: Attachment) => {
    setBusy(`กำลังลบ ${file.name}…`);
    const { error } = await storage().remove([file.path]);
    setBusy("");
    if (error) showToast({ text: "ลบไฟล์ไม่สำเร็จ", tone: "error" });
    else {
      await logFile(taskId, false, file.name);
      router.refresh();
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className={sectionTitleClass}>ไฟล์แนบ</h2>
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
            <button type="button" onClick={() => remove(f)} aria-label={`ลบ ${f.name}`} className="size-11 shrink-0 text-ink-3 hover:text-danger">
              ×
            </button>
          </div>
        ))}
      </div>
      <form onSubmit={(e) => e.preventDefault()}>
        <label className={`${secondaryButtonClass} w-full cursor-pointer`}>
          {busy || "แนบไฟล์ (ไม่เกิน 10 MB)"}
          <input ref={input} type="file" multiple className="sr-only" disabled={Boolean(busy)} onChange={(e) => upload(e.target.files)} />
        </label>
      </form>
    </section>
  );
}

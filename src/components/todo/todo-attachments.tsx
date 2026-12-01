"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileArchive,
  FileCode,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Paperclip,
  Presentation,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { browserDb } from "@/hooks/use-work";
import { qk } from "@/lib/queries";
import { TODO } from "@/lib/th";
import { showToast } from "@/lib/toast";
import type { TodoFile } from "@/lib/todo";
import { FILE_MAX, getFileTypeInfo, isImageFile, listTodoFiles, removeTodoFiles, uploadTodoFiles, type FileKind } from "@/lib/todo-files";
import { cn } from "@/lib/utils";

export const formatFileSize = (n: number) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export function FileKindIcon({ kind, className }: { kind: FileKind; className?: string }) {
  const cls = cn("size-4 shrink-0", className);
  switch (kind) {
    case "image":
      return <ImageIcon aria-hidden="true" className={cls} />;
    case "pdf":
    case "doc":
      return <FileText aria-hidden="true" className={cls} />;
    case "sheet":
      return <FileSpreadsheet aria-hidden="true" className={cls} />;
    case "slide":
      return <Presentation aria-hidden="true" className={cls} />;
    case "video":
      return <Film aria-hidden="true" className={cls} />;
    case "audio":
      return <Music aria-hidden="true" className={cls} />;
    case "archive":
      return <FileArchive aria-hidden="true" className={cls} />;
    case "code":
      return <FileCode aria-hidden="true" className={cls} />;
    default:
      return <Paperclip aria-hidden="true" className={cls} />;
  }
}

/** แสดงไฟล์แนบบนการ์ดงานในหน้า To-do: รูปภาพขึ้นเป็นพรีวิวรูปงาน ไฟล์อื่นขึ้นไอคอน+ชนิดไฟล์+ชื่อ */
export function TodoCardAttachments({ todoId }: { todoId: string }) {
  const { data: files } = useQuery({
    queryKey: ["todoFiles", todoId],
    queryFn: () => listTodoFiles(browserDb(), todoId),
    staleTime: 60_000,
  });

  if (!files?.length) return null;

  const images = files.filter((f) => f.image && f.url);
  const others = files.filter((f) => !(f.image && f.url));

  return (
    <div className="flex flex-col gap-2">
      {images.length > 0 ? (
        <div
          className={cn(
            "grid gap-1.5",
            images.length === 1 ? "grid-cols-1" : images.length === 2 ? "grid-cols-2" : "grid-cols-3",
          )}
        >
          {images.slice(0, 6).map((f, idx) => {
            const info = getFileTypeInfo(f.name, f.mimeType);
            const extra = idx === 5 && images.length > 6 ? images.length - 6 : 0;
            return (
              <a
                key={f.path}
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                title={`${f.name} (${info.label} · ${formatFileSize(f.size)})`}
                className="group relative overflow-hidden rounded-xl border border-line bg-subtle"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={f.url}
                  alt={f.name}
                  loading="lazy"
                  className={cn(
                    "w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]",
                    images.length === 1 ? "max-h-52" : "h-28",
                  )}
                />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/70 via-black/35 to-transparent px-2 py-1.5 text-[11px] font-medium text-white">
                  <ImageIcon aria-hidden="true" className="size-3 shrink-0" />
                  <span className="truncate">{f.name}</span>
                  <span className="ml-auto shrink-0 rounded bg-white/20 px-1 py-0.5 text-[10px] font-bold uppercase backdrop-blur-xs">
                    {info.ext}
                  </span>
                </span>
                {extra > 0 ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-base font-bold text-white">
                    +{extra}
                  </span>
                ) : null}
              </a>
            );
          })}
        </div>
      ) : null}

      {others.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {others.map((f) => {
            const info = getFileTypeInfo(f.name, f.mimeType);
            return (
              <a
                key={f.path}
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                title={`${f.name} (${info.label} · ${formatFileSize(f.size)})`}
                className="flex max-w-full items-center gap-1.5 rounded-xl border border-line bg-subtle/80 px-2.5 py-1.5 text-xs transition-colors hover:border-brand hover:bg-surface"
              >
                <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold", info.badgeClass)}>
                  <FileKindIcon kind={info.kind} className="size-3" />
                  {info.ext}
                </span>
                <span className="min-w-0 max-w-[11rem] truncate font-medium text-ink">{f.name}</span>
                <span className="shrink-0 text-[11px] text-ink-3">{formatFileSize(f.size)}</span>
              </a>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** รายการไฟล์แนบในหน้าต่างรายละเอียดงาน (TodoSheet) พร้อมพรีวิวรูปและป้ายบอกชนิดไฟล์ */
export function TodoFileGrid({ files, onRemove }: { files: TodoFile[]; onRemove: (f: TodoFile) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {files.map((f) => {
        const info = getFileTypeInfo(f.name, f.mimeType);
        return (
          <li key={f.path} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
            {f.image && f.url ? (
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="group relative block bg-subtle">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.name} className="h-24 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute top-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                  {info.label} · {info.ext}
                </span>
              </a>
            ) : (
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-24 flex-col items-center justify-center gap-1.5 bg-subtle px-2 text-ink-2 transition-colors hover:bg-subtle/70"
              >
                <span className={cn("inline-flex size-10 items-center justify-center rounded-xl", info.badgeClass)}>
                  <FileKindIcon kind={info.kind} className="size-5" />
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", info.badgeClass)}>
                  {info.label} · {info.ext}
                </span>
              </a>
            )}
            <div className="flex items-center gap-1 px-2 py-1.5">
              <div className="min-w-0 flex-1">
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate text-xs font-medium text-brand hover:underline"
                  title={`${f.name} · ${formatFileSize(f.size)}`}
                >
                  {f.name}
                </a>
                <p className="text-[10px] text-ink-3">{formatFileSize(f.size)}</p>
              </div>
              <button
                type="button"
                aria-label={`${TODO.removeFile}: ${f.name}`}
                onClick={() => onRemove(f)}
                className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-3 hover:bg-danger-soft hover:text-danger"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** พรีวิวไฟล์ที่เลือกไว้ตอนกำลังสร้างงานใหม่ (ยังไม่กดบันทึก) */
export function PendingFileGrid({ files, onRemove }: { files: File[]; onRemove: (index: number) => void }) {
  const previews = useMemo(
    () =>
      files.map((f) => ({
        file: f,
        info: getFileTypeInfo(f.name, f.type),
        url: isImageFile(f.name, f.type) ? URL.createObjectURL(f) : undefined,
      })),
    [files],
  );

  useEffect(() => {
    return () => {
      for (const p of previews) {
        if (p.url) URL.revokeObjectURL(p.url);
      }
    };
  }, [previews]);

  if (!previews.length) return null;

  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {previews.map(({ file, info, url }, index) => (
        <li key={`${index}-${file.name}-${file.size}`} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
          {url ? (
            <div className="relative bg-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={file.name} className="h-24 w-full object-cover" />
              <span className="absolute top-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                {info.label} · {info.ext}
              </span>
            </div>
          ) : (
            <div className="flex h-24 flex-col items-center justify-center gap-1.5 bg-subtle px-2 text-ink-2">
              <span className={cn("inline-flex size-10 items-center justify-center rounded-xl", info.badgeClass)}>
                <FileKindIcon kind={info.kind} className="size-5" />
              </span>
              <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", info.badgeClass)}>
                {info.label} · {info.ext}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1 px-2 py-1.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink" title={file.name}>
                {file.name}
              </p>
              <p className="text-[10px] text-ink-3">{formatFileSize(file.size)}</p>
            </div>
            <button
              type="button"
              aria-label={`${TODO.removeFile}: ${file.name}`}
              onClick={() => onRemove(index)}
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-3 hover:bg-danger-soft hover:text-danger"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** ไฟล์แนบในหน้ารายละเอียดงาน: แนบ/ลบได้ พรีวิวรูป และลงประวัติงานทุกครั้ง */
export function TaskFiles({ taskId }: { taskId: string }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const key = ["todoFiles", taskId];
  const { data: files = [] } = useQuery({ queryKey: key, queryFn: () => listTodoFiles(browserDb(), taskId), staleTime: 60_000 });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: qk.task(taskId) });
  };

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = [...list];
    const tooBig = picked.filter((f) => f.size > FILE_MAX).map((f) => f.name);
    setBusy(true);
    try {
      const db = browserDb();
      const ok = picked.filter((f) => f.size <= FILE_MAX);
      const failed = await uploadTodoFiles(db, taskId, ok);
      for (const f of ok.filter((f) => !failed.includes(f.name))) await db.rpc("log_attachment", { p_task_id: taskId, p_added: true, p_name: f.name });
      if (tooBig.length) showToast({ text: TODO.tooBig(tooBig.join(", ")) });
      else if (failed.length) showToast({ text: TODO.uploadFailed(failed.join(", ")) });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
      refresh();
    }
  };

  const remove = async (f: TodoFile) => {
    if (!window.confirm(TODO.confirmFile(f.name))) return;
    const db = browserDb();
    const error = await removeTodoFiles(db, [f.path]);
    if (error) showToast({ text: TODO.removeFailed });
    else await db.rpc("log_attachment", { p_task_id: taskId, p_added: false, p_name: f.name });
    refresh();
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-bold">{TODO.files}</h2>
      {files.length ? <TodoFileGrid files={files} onRemove={remove} /> : null}
      <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface px-4 text-sm font-semibold text-ink-2 hover:border-brand hover:text-brand">
        <Paperclip aria-hidden="true" className="size-4" />
        {busy ? TODO.uploading : TODO.attach}
        <input ref={input} type="file" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files)} />
      </label>
    </section>
  );
}

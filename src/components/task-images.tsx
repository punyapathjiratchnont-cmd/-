"use client";

import { Suspense, use, useState } from "react";
import { useT } from "@/hooks/use-settings";
import { imageUrl } from "@/lib/image-store";
import type { TaskImage } from "@/lib/tasks";

function Img({ id, alt, className }: { id: string; alt: string; className: string }) {
  const url = use(imageUrl(id));
  // blob: URL จึงใช้ next/image ไม่ได้
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className={className} /> : <div className={`${className} bg-cream-dark`} />;
}

/** รูปที่แนบกับงาน: อัปโหลดหลายรูป/ลากมาวาง/ถ่ายจากมือถือ, กดดูรูปขยาย, ลบได้ */
export function TaskImages({
  images,
  onAdd,
  onRemove,
}: {
  images: TaskImage[];
  /** ย่อและเก็บรูป คืนจำนวนที่ไม่สำเร็จ */
  onAdd: (files: File[]) => Promise<number>;
  onRemove: (id: string) => void;
}) {
  const t = useT();
  const [viewing, setViewing] = useState<TaskImage | null>(null);
  const [failed, setFailed] = useState(0);
  const [busy, setBusy] = useState(false);

  const add = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length || busy) return;
    setBusy(true);
    try {
      setFailed(await onAdd(files));
    } catch {
      setFailed(files.length);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {images.length ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {images.map((img) => (
            <li key={img.id} className="group relative aspect-square overflow-hidden rounded-xl border-2 border-indigo">
              <button
                type="button"
                onClick={() => setViewing(img)}
                aria-label={t("td.viewImage", { name: img.name })}
                className="block h-full w-full"
              >
                <Suspense fallback={<div className="h-full w-full animate-pulse bg-cream-dark" />}>
                  <Img id={img.id} alt={img.name} className="h-full w-full object-cover" />
                </Suspense>
              </button>
              <button
                type="button"
                onClick={() => onRemove(img.id)}
                aria-label={t("td.removeImage", { name: img.name })}
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-indigo text-cream opacity-90 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add(e.dataTransfer.files);
        }}
        className={`flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo/60 px-4 py-3 text-center text-sm transition-colors hover:bg-cream-dark focus-within:outline-2 focus-within:outline-indigo ${
          busy ? "opacity-50" : ""
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="9" cy="10" r="1.8" />
          <path d="M21 16l-5-5-8 9" />
        </svg>
        <span>{t("td.dropHint")}</span>
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = ""; // เลือกไฟล์เดิมซ้ำได้
          }}
        />
      </label>
      {failed ? (
        <p role="alert" className="text-sm">
          {t("td.imageError", { n: failed })}
        </p>
      ) : null}

      {viewing ? (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => setViewing(null)}
          onClick={(e) => e.currentTarget.close()}
          className="m-auto max-h-[94vh] max-w-[96vw] overflow-visible bg-transparent p-0 backdrop:bg-black/85"
        >
          <Suspense fallback={null}>
            <Img id={viewing.id} alt={viewing.name} className="max-h-[90vh] max-w-[94vw] rounded-lg object-contain" />
          </Suspense>
        </dialog>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/hooks/use-settings";
import {
  backupFileName,
  createBackup,
  downloadBackup,
  parseBackup,
  restoreBackup,
  type Backup,
} from "@/lib/backup";

const button =
  "flex min-h-14 flex-1 items-center justify-center rounded-2xl border-2 border-indigo px-5 text-lg font-medium transition-colors hover:bg-cream-dark disabled:opacity-40";

function formatLocalTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ") || "?";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** สำรอง/กู้คืนข้อมูลทั้งหมดเป็นไฟล์ JSON (รวมรูป) — เพราะข้อมูลอยู่ในเบราว์เซอร์เครื่องเดียว */
export function BackupPanel() {
  const t = useT();
  const [busyAction, setBusyAction] = useState<"export" | "import" | "restore" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busy = busyAction !== null;

  useEffect(() => () => clearTimeout(reloadTimer.current), []);

  const exportData = async () => {
    setBusyAction("export");
    setMessage(null);
    try {
      const name = backupFileName();
      downloadBackup(await createBackup(), name);
      setMessage({ ok: true, text: t("backup.exported", { name }) });
    } catch {
      setMessage({ ok: false, text: t("backup.failed") });
    } finally {
      setBusyAction(null);
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setBusyAction("import");
    setMessage(null);
    try {
      setPending(parseBackup(await file.text())); // ยังไม่แตะข้อมูลจริง รอผู้ใช้ยืนยันก่อน
    } catch {
      setPending(null);
      setMessage({ ok: false, text: t("backup.invalid") });
    } finally {
      setBusyAction(null);
    }
  };

  const replaceData = async () => {
    if (!pending) return;
    setBusyAction("restore");
    setMessage(null);
    try {
      await restoreBackup(pending);
      setPending(null);
      setMessage({ ok: true, text: t("backup.restored") });
      reloadTimer.current = setTimeout(() => window.location.reload(), 800);
    } catch {
      setMessage({ ok: false, text: t("backup.failed") });
      setBusyAction(null);
    }
  };

  return (
    <section aria-labelledby="backup-heading" className="flex flex-col gap-4">
      <div>
        <h2 id="backup-heading" className="text-xl font-semibold">
          {t("backup.title")}
        </h2>
        <p className="opacity-70">{t("backup.desc")}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={exportData} disabled={busy} className={button}>
          {busyAction === "export" ? t("backup.working") : t("backup.export")}
        </button>
        <label
          className={`${button} focus-within:outline-2 focus-within:outline-indigo ${
            busy ? "pointer-events-none opacity-40" : "cursor-pointer"
          }`}
        >
          {busyAction === "import" ? t("backup.working") : t("backup.import")}
          <input
            type="file"
            accept="application/json,.json"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              void pickFile(e.target.files?.[0]);
              e.target.value = ""; // เลือกไฟล์เดิมซ้ำได้
            }}
          />
        </label>
      </div>

      {pending ? (
        <div role="alertdialog" aria-label={t("backup.import")} className="flex flex-col gap-3 rounded-2xl border-2 border-indigo p-4">
          <p>{t("backup.confirm", { date: formatLocalTimestamp(pending.exportedAt) })}</p>
          <div className="flex gap-2 text-base font-medium">
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={busy}
              className="flex-1 rounded-full border-2 border-indigo px-4 py-2.5 transition-colors hover:bg-indigo hover:text-cream disabled:opacity-40"
            >
              {t("backup.cancel")}
            </button>
            <button
              type="button"
              autoFocus
              onClick={replaceData}
              disabled={busy}
              className="flex-1 rounded-full bg-indigo px-4 py-2.5 text-cream transition-opacity hover:opacity-85 disabled:opacity-40"
            >
              {busyAction === "restore" ? t("backup.working") : t("backup.replace")}
            </button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p role="status" className={message.ok ? "" : "font-medium"}>
          {message.ok ? "✓ " : "⚠ "}
          {message.text}
        </p>
      ) : null}
    </section>
  );
}

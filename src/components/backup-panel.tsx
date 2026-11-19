"use client";

import { useState } from "react";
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

/** สำรอง/กู้คืนข้อมูลทั้งหมดเป็นไฟล์ JSON (รวมรูป) — เพราะข้อมูลอยู่ในเบราว์เซอร์เครื่องเดียว */
export function BackupPanel() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  const exportData = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const name = backupFileName();
      downloadBackup(await createBackup(), name);
      setMessage({ ok: true, text: t("backup.exported", { name }) });
    } catch {
      setMessage({ ok: false, text: t("backup.failed") });
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    try {
      setPending(parseBackup(await file.text())); // ยังไม่แตะข้อมูลจริง รอผู้ใช้ยืนยันก่อน
    } catch {
      setPending(null);
      setMessage({ ok: false, text: t("backup.invalid") });
    }
  };

  const replaceData = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending);
      setPending(null);
      setMessage({ ok: true, text: t("backup.restored") });
      setTimeout(() => window.location.reload(), 800);
    } catch {
      setMessage({ ok: false, text: t("backup.failed") });
      setBusy(false);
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
          {busy && !pending ? t("backup.working") : t("backup.export")}
        </button>
        <label className={`${button} cursor-pointer focus-within:outline-2 focus-within:outline-indigo ${busy ? "opacity-40" : ""}`}>
          {t("backup.import")}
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
          <p>{t("backup.confirm", { date: pending.exportedAt.slice(0, 16).replace("T", " ") || "?" })}</p>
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
              {busy ? t("backup.working") : t("backup.replace")}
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

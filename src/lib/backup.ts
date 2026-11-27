import { listImages, replaceAllImages } from "@/lib/image-store";

// ไฟล์สำรอง = ทุกอย่างที่แอปเก็บไว้ในเบราว์เซอร์ (localStorage คีย์ขึ้นต้น "calender:" + รูปใน IndexedDB)
const PREFIX = "calender:";
const isRemindedKey = (key: string) => key === "calender:reminded" || key.endsWith(":reminded"); // บันทึกการแจ้งเตือนที่เตือนไปแล้ว ไม่จำเป็นต้องสำรอง

export type Backup = {
  app: "calender";
  version: 1;
  exportedAt: string;
  storage: Record<string, string>;
  images: Record<string, string>; // id -> data URL
};

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export async function createBackup(): Promise<Backup> {
  const storage: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith(PREFIX) && !isRemindedKey(key)) storage[key] = window.localStorage.getItem(key) ?? "";
  }
  const images: Record<string, string> = {};
  for (const [id, blob] of await listImages()) images[id] = await blobToDataUrl(blob);
  return { app: "calender", version: 1, exportedAt: new Date().toISOString(), storage, images };
}

export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `calender-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

export function downloadBackup(backup: Backup, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** อ่านและตรวจไฟล์สำรอง — โยน Error ถ้าไม่ใช่ไฟล์ของแอปนี้ (ไม่แตะข้อมูลปัจจุบันจนกว่าจะเรียก restoreBackup) */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("invalid");
  }
  const b = data as Partial<Backup> | null;
  if (
    !b ||
    b.app !== "calender" ||
    b.version !== 1 ||
    typeof b.storage !== "object" ||
    !b.storage ||
    Array.isArray(b.storage) ||
    (b.images !== undefined && (typeof b.images !== "object" || !b.images || Array.isArray(b.images)))
  ) {
    throw new Error("invalid");
  }
  const storage: Record<string, string> = {};
  for (const [key, value] of Object.entries(b.storage)) {
    if (key.startsWith(PREFIX) && !isRemindedKey(key) && typeof value === "string") storage[key] = value;
  }
  const images: Record<string, string> = {};
  for (const [id, url] of Object.entries(b.images ?? {})) {
    if (typeof url === "string" && url.startsWith("data:image/")) images[id] = url;
  }
  return { app: "calender", version: 1, exportedAt: String(b.exportedAt ?? ""), storage, images };
}

/** แทนที่ข้อมูลปัจจุบันทั้งหมดด้วยข้อมูลในไฟล์สำรอง (กู้คืนของเดิมกลับหากเขียนล้มเหลว) */
export async function restoreBackup(backup: Backup): Promise<void> {
  // เตรียมรูปให้เสร็จก่อนลบของเดิม — ถ้าไฟล์เสีย จะได้ไม่เสียข้อมูลปัจจุบัน
  const images: [string, Blob][] = [];
  for (const [id, url] of Object.entries(backup.images)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("invalid image");
    images.push([id, await res.blob()]);
  }

  // เก็บ snapshot ของเดิมไว้สำหรับ rollback หากเกิด QuotaExceededError
  const prevStorage: [string, string][] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith(PREFIX)) prevStorage.push([key, window.localStorage.getItem(key) ?? ""]);
  }
  const prevImages = await listImages();

  // เขียน IndexedDB แบบ atomic transaction ก่อน (ถ้าพังของเดิมในทั้ง DB และ localStorage ยังอยู่ครบ)
  await replaceAllImages(images);

  try {
    for (const [key] of prevStorage) window.localStorage.removeItem(key);
    for (const [key, value] of Object.entries(backup.storage)) window.localStorage.setItem(key, value);
  } catch (err) {
    // Rollback localStorage และ IndexedDB กลับสภาพเดิม
    for (const key of Object.keys(backup.storage)) window.localStorage.removeItem(key);
    for (const [key, value] of prevStorage) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // ข้ามหากกู้คืนบางคีย์ไม่ได้
      }
    }
    await replaceAllImages(prevImages).catch(() => {});
    throw err;
  }
}

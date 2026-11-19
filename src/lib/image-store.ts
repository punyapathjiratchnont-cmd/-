// เก็บรูปที่แนบกับงานใน IndexedDB (localStorage เล็กเกินไปสำหรับรูป ~5MB)
// รูปถูกย่อก่อนเก็บ (ด้านยาวสุด 1600px, JPEG) ให้ไฟล์ละไม่กี่ร้อย KB

const DB_NAME = "calender-images";
const STORE = "images";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export const putImage = (id: string, blob: Blob) => run("readwrite", (s) => s.put(blob, id)).then(() => undefined);
export const getImage = (id: string) => run<Blob | undefined>("readonly", (s) => s.get(id));
export const deleteImage = (id: string) => run("readwrite", (s) => s.delete(id)).then(() => undefined);

/** ย่อรูปและแปลงเป็น JPEG — ถ้าย่อไม่ได้และไฟล์ไม่ใหญ่เกิน 3MB ใช้ไฟล์เดิม */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff"; // JPEG ไม่มีความโปร่งใส
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob) return blob;
  } catch {
    // ตกไปใช้ไฟล์เดิมด้านล่าง
  }
  if (file.size <= 3 * 1024 * 1024) return file;
  throw new Error("image too large");
}

// ---- URL สำหรับแสดงรูป (แคชต่อ id เพื่อไม่ต้องสร้างซ้ำ) ----
const urlCache = new Map<string, Promise<string | null>>();

export function imageUrl(id: string): Promise<string | null> {
  let p = urlCache.get(id);
  if (!p) {
    p = getImage(id)
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => null);
    urlCache.set(id, p);
  }
  return p;
}

export function forgetImageUrl(id: string) {
  const p = urlCache.get(id);
  urlCache.delete(id);
  p?.then((url) => url && URL.revokeObjectURL(url));
}

// ---- ใช้ตอนสำรอง/กู้คืนข้อมูล ----
export async function listImages(): Promise<[string, Blob][]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const out: [string, Blob][] = [];
      const req = db.transaction(STORE, "readonly").objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          out.push([String(cursor.key), cursor.value as Blob]);
          cursor.continue();
        } else resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export const clearImages = () => run("readwrite", (s) => s.clear()).then(() => undefined);

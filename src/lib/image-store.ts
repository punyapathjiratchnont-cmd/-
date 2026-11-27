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
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      let result: T;
      let hasResult = false;
      req.onsuccess = () => {
        result = req.result;
        hasResult = true;
        if (mode === "readonly") resolve(result);
      };
      req.onerror = () => reject(req.error);
      if (mode === "readwrite") {
        tx.oncomplete = () => resolve(hasResult ? result : (undefined as T));
        tx.onerror = () => reject(tx.error ?? req.error);
        tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
      }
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
    const canvas = document.createElement("canvas");
    try {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.fillStyle = "#fff"; // JPEG ไม่มีความโปร่งใส
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } finally {
      bitmap.close();
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob) return blob;
  } catch {
    // ตกไปใช้ไฟล์เดิมด้านล่าง
  }
  if (file.size <= 3 * 1024 * 1024) return file;
  throw new Error("image too large");
}

// ---- URL สำหรับแสดงรูป (แคชต่อ id แบบจำกัดขนาด เพื่อไม่ต้องสร้างซ้ำและไม่รั่วหน่วยความจำ) ----
const MAX_URL_CACHE = 50;
const urlCache = new Map<string, Promise<string | null>>();

export function imageUrl(id: string): Promise<string | null> {
  let p = urlCache.get(id);
  if (p) {
    // ย้ายไปท้าย Map (LRU)
    urlCache.delete(id);
    urlCache.set(id, p);
    return p;
  }
  p = getImage(id)
    .then((blob) => {
      if (!blob) {
        urlCache.delete(id);
        return null;
      }
      return URL.createObjectURL(blob);
    })
    .catch(() => {
      urlCache.delete(id);
      return null;
    });
  urlCache.set(id, p);
  while (urlCache.size > MAX_URL_CACHE) {
    const oldest = urlCache.keys().next().value;
    if (oldest !== undefined) forgetImageUrl(oldest);
    else break;
  }
  return p;
}

export function forgetImageUrl(id: string) {
  const p = urlCache.get(id);
  urlCache.delete(id);
  p?.then((url) => url && URL.revokeObjectURL(url));
}

export function revokeAllImageUrls() {
  for (const id of [...urlCache.keys()]) forgetImageUrl(id);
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

export async function clearImages(): Promise<void> {
  revokeAllImageUrls();
  await run("readwrite", (s) => s.clear());
}

/** แทนที่รูปทั้งหมดใน transaction เดียว — ถ้าล้มเหลว (เช่นพื้นที่เต็ม) IndexedDB จะ rollback ให้เอง */
export async function replaceAllImages(entries: [string, Blob][]): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      store.clear();
      for (const [id, blob] of entries) store.put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
    });
    revokeAllImageUrls();
  } finally {
    db.close();
  }
}

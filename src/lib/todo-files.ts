// ไฟล์แนบของ to-do: อัปโหลดตรงจากเบราว์เซอร์ไป Storage — สิทธิ์ตรวจที่ฐานข้อมูล
import type { SupabaseClient } from "@supabase/supabase-js";
import type { TodoFile } from "@/lib/todo";

export const FILE_BUCKET = "todo-files";
export const FILE_MAX = 10 * 1024 * 1024;

/** ชื่อไฟล์ภาษาไทยใช้เป็น key ของ Storage ตรง ๆ ไม่ได้ จึงเข้ารหัสเป็น base64url */
function encodeName(name: string) {
  const bytes = new TextEncoder().encode(name.slice(-120));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeName(key: string) {
  const encoded = key.slice(key.indexOf("_") + 1).replace(/-/g, "+").replace(/_/g, "/");
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  } catch {
    return key;
  }
}

const BLOCKED_EXTS = new Set(["svg", "html", "htm", "xhtml", "js", "mjs", "cjs", "exe", "bat", "cmd", "sh", "ps1", "msi"]);
const BLOCKED_MIMES = new Set(["image/svg+xml", "text/html", "application/xhtml+xml", "text/javascript", "application/javascript"]);

/** คืนรายชื่อไฟล์ที่อัปโหลดไม่สำเร็จ (รวมไฟล์ที่ใหญ่เกินหรือชนิดไม่อนุญาต) */
export async function uploadTodoFiles(db: SupabaseClient, todoId: string, files: File[]): Promise<string[]> {
  const failed: string[] = [];
  for (const [index, file] of files.entries()) {
    const ext = fileExt(file.name);
    const mime = (file.type ?? "").toLowerCase();
    if (file.size > FILE_MAX || BLOCKED_EXTS.has(ext) || BLOCKED_MIMES.has(mime)) {
      failed.push(file.name);
      continue;
    }
    const path = `${todoId}/${Date.now()}${index}_${encodeName(file.name)}`;
    const contentType = isImageFile(file.name, mime) ? mime || undefined : "application/octet-stream";
    const { error } = await db.storage.from(FILE_BUCKET).upload(path, file, { contentType });
    if (error) failed.push(file.name);
  }
  return failed;
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico", "heic"]);

export type FileKind = "image" | "pdf" | "doc" | "sheet" | "slide" | "video" | "audio" | "archive" | "code" | "file";

export type FileTypeInfo = {
  kind: FileKind;
  ext: string;
  label: string;
  badgeClass: string;
};

export function fileExt(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx > 0 && idx < name.length - 1 ? name.slice(idx + 1).toLowerCase() : "";
}

export function isImageFile(name: string, mimeType?: string): boolean {
  const mime = (mimeType ?? "").toLowerCase();
  if (mime === "image/svg+xml") return false;
  if (mime.startsWith("image/")) return true;
  return IMAGE_EXTS.has(fileExt(name));
}

export function getFileTypeInfo(name: string, mimeType?: string): FileTypeInfo {
  const ext = fileExt(name);
  const mime = (mimeType ?? "").toLowerCase();

  if (isImageFile(name, mime)) {
    return { kind: "image", ext: ext ? ext.toUpperCase() : "IMG", label: "รูปภาพ", badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300" };
  }
  if (mime === "application/pdf" || ext === "pdf") {
    return { kind: "pdf", ext: "PDF", label: "PDF", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300" };
  }
  if (["doc", "docx", "rtf", "odt", "pages"].includes(ext) || mime.includes("word")) {
    return { kind: "doc", ext: ext ? ext.toUpperCase() : "DOC", label: "เอกสาร", badgeClass: "bg-blue-500/15 text-blue-700 dark:text-blue-300" };
  }
  if (["xls", "xlsx", "csv", "ods", "numbers"].includes(ext) || mime.includes("spreadsheet") || mime.includes("excel")) {
    return { kind: "sheet", ext: ext ? ext.toUpperCase() : "XLS", label: "ตาราง", badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" };
  }
  if (["ppt", "pptx", "key", "odp"].includes(ext) || mime.includes("presentation") || mime.includes("powerpoint")) {
    return { kind: "slide", ext: ext ? ext.toUpperCase() : "PPT", label: "สไลด์", badgeClass: "bg-orange-500/15 text-orange-700 dark:text-orange-300" };
  }
  if (mime.startsWith("video/") || ["mp4", "mov", "webm", "mkv", "avi"].includes(ext)) {
    return { kind: "video", ext: ext ? ext.toUpperCase() : "VIDEO", label: "วิดีโอ", badgeClass: "bg-purple-500/15 text-purple-700 dark:text-purple-300" };
  }
  if (mime.startsWith("audio/") || ["mp3", "wav", "m4a", "ogg", "flac"].includes(ext)) {
    return { kind: "audio", ext: ext ? ext.toUpperCase() : "AUDIO", label: "เสียง", badgeClass: "bg-pink-500/15 text-pink-700 dark:text-pink-300" };
  }
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext) || mime.includes("zip") || mime.includes("compressed")) {
    return { kind: "archive", ext: ext ? ext.toUpperCase() : "ZIP", label: "ไฟล์บีบอัด", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300" };
  }
  if (["txt", "md", "json", "js", "ts", "tsx", "jsx", "html", "css", "py", "sql"].includes(ext)) {
    return { kind: "code", ext: ext.toUpperCase(), label: "ข้อความ/โค้ด", badgeClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300" };
  }
  return { kind: "file", ext: ext ? ext.toUpperCase() : "FILE", label: "ไฟล์แนบ", badgeClass: "bg-subtle text-ink-2" };
}

export async function listTodoFiles(db: SupabaseClient, todoId: string): Promise<TodoFile[]> {
  const bucket = db.storage.from(FILE_BUCKET);
  const { data, error } = await bucket.list(todoId, { sortBy: { column: "created_at", order: "asc" } });
  if (error || !data?.length) return [];
  const items = data.map((f) => {
    const name = decodeName(f.name);
    const mimeType = String(f.metadata?.mimetype ?? "") || undefined;
    return { path: `${todoId}/${f.name}`, name, size: Number(f.metadata?.size ?? 0), mimeType, image: isImageFile(name, mimeType) };
  });
  const imagePaths = items.filter((x) => x.image).map((x) => x.path);
  const otherPaths = items.filter((x) => !x.image).map((x) => x.path);
  const [imgSigned, otherSigned] = await Promise.all([
    imagePaths.length ? bucket.createSignedUrls(imagePaths, 3600) : Promise.resolve({ data: [] }),
    otherPaths.length ? bucket.createSignedUrls(otherPaths, 3600, { download: true }) : Promise.resolve({ data: [] }),
  ]);
  const urlMap = new Map<string, string>();
  imagePaths.forEach((p, i) => {
    const u = imgSigned.data?.[i]?.signedUrl;
    if (u) urlMap.set(p, u);
  });
  otherPaths.forEach((p, i) => {
    const u = otherSigned.data?.[i]?.signedUrl;
    if (u) urlMap.set(p, u);
  });
  return items.map((item) => ({ ...item, url: urlMap.get(item.path) }));
}

export async function removeTodoFiles(db: SupabaseClient, paths: string[]) {
  if (!paths.length) return null;
  return (await db.storage.from(FILE_BUCKET).remove(paths)).error;
}

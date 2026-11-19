// ตัวช่วยเรื่องวันที่ — ใช้ "YYYY-MM-DD" (เวลาท้องถิ่น) เป็นคีย์วันทั้งแอป

export const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const pad = (n: number) => String(n).padStart(2, "0");

export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** "20 nov" */
export function formatDay(key: string): string {
  const d = parseKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "20 nov 2026" */
export function formatDayWithYear(key: string): string {
  return `${formatDay(key)} ${parseKey(key).getFullYear()}`;
}

/** "Thursday · 20 nov" */
export function formatDayFull(key: string): string {
  return `${WEEKDAYS[parseKey(key).getDay()]} · ${formatDay(key)}`;
}

// กติกาดักข้อมูลมั่วในบัตรสมาชิก (ใช้ทั้งเบราว์เซอร์และเซิร์ฟเวอร์ ผ่าน schemas.ts)

/** เบอร์ไทย: มือถือ 06/08/09 + 8 หลัก หรือเบอร์บ้าน 02–07 + 7 หลัก และไม่ใช่เลขซ้ำ/เลขเรียง */
export function isRealPhone(raw: string): boolean {
  const v = raw.replace(/[\s-]/g, "");
  const mobile = /^0[689]\d{8}$/.test(v);
  const landline = /^0[2-7]\d{7}$/.test(v);
  if (!mobile && !landline) return false;
  const rest = v.slice(2); // ตัดรหัสนำหน้า
  if (/^(\d)\1+$/.test(rest)) return false; // 0811111111
  if (/(\d)\1{5,}/.test(v)) return false; // เลขเดียวกันติดกัน 6 ตัวขึ้นไป
  const seq = "01234567890123456789";
  const rev = "98765432109876543210";
  if (seq.includes(rest) || rev.includes(rest)) return false; // 0812345678 แบบเรียงทั้งเบอร์
  if (/^(\d{2})\1+$/.test(rest) || /^(\d{3})\1+\d?$/.test(rest)) return false; // 0812121212
  return true;
}

/** ตัวอักษรไทย/อังกฤษ (และสระ วรรณยุกต์) */
const LETTER = /[A-Za-zก-๏]/;

/** ชื่อ: ตัวอักษรไทย/อังกฤษ เว้นวรรค จุด ขีด ได้ ไม่มีตัวเลขหรือสัญลักษณ์ ไม่ใช่ตัวเดียวซ้ำๆ */
export function isRealName(raw: string): boolean {
  const v = raw.trim().replace(/\s+/g, " ");
  if (v.length < 2) return false;
  if (!/^[A-Za-zก-๏ .\-']+$/.test(v)) return false;
  const letters = [...v].filter((c) => LETTER.test(c));
  if (letters.length < 2) return false;
  if (new Set(letters.map((c) => c.toLowerCase())).size < 2) return false; // aaaa, กกกก
  if (/(.)\1{3,}/u.test(v)) return false; // ตัวเดิมติดกัน 4 ตัวขึ้นไป
  return true;
}

/** โรงเรียน: มีตัวอักษรอย่างน้อย 3 ตัว ไม่ใช่สัญลักษณ์ล้วน ไม่ใช่ตัวซ้ำ ไม่ใช่คำมั่ว เช่น "-", "ไม่มี" */
export function isRealSchool(raw: string): boolean {
  const v = raw.trim().replace(/\s+/g, " ");
  if (v.length < 3) return false;
  if (!/^[A-Za-zก-๏0-9 .\-()'/]+$/.test(v)) return false;
  const letters = [...v].filter((c) => LETTER.test(c));
  if (letters.length < 3) return false;
  if (new Set(letters.map((c) => c.toLowerCase())).size < 3) return false;
  if (/(.)\1{3,}/u.test(v)) return false;
  if (/^(ไม่มี|ไม่รู้|test|asdf|qwer|abc|xxx)/i.test(v)) return false;
  return true;
}

/** อายุ 6–100 ปี (เวลาไทย) */
export function isRealBirthDate(iso: string): boolean {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const youngest = `${y - 6}-${pad(m)}-${pad(d)}`;
  const oldest = `${y - 100}-${pad(m)}-${pad(d)}`;
  return iso >= oldest && iso <= youngest;
}

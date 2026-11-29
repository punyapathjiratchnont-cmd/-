/** กัน open-redirect: รับเฉพาะ path ภายในเว็บ และไม่วนกลับ /login */
export function safePath(raw: unknown, fallback = "/stats"): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return fallback;
  }
  try {
    const url = new URL(raw, "http://localhost");
    if (url.origin !== "http://localhost" || url.pathname === "/login") return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

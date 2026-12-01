import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import { SUPABASE_URL } from "@/lib/supabase/config";
import { APP } from "@/lib/th";

export type PushPayload = { body: string; url: string; badge?: number };
type Sub = { endpoint: string; p256dh: string; auth: string };

const ALLOWED_PUSH_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "updates-autopush.stage.mozaws.net",
];
const ALLOWED_PUSH_SUFFIXES = [".push.apple.com", ".notify.windows.com", ".push.services.mozilla.com"];

/** ตรวจว่า Web Push endpoint เป็น HTTPS ของผู้ให้บริการ Push จริง ป้องกัน SSRF */
export function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOSTS.includes(host) || ALLOWED_PUSH_SUFFIXES.some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

function ready(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  try {
    setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
    return true;
  } catch (err) {
    console.error("[push] invalid VAPID config", err);
    return false;
  }
}

/** ส่งถึงอุปกรณ์ทีละเครื่อง คืน endpoint ที่หมดอายุแล้ว (ควรลบทิ้ง) */
export async function sendPush(subs: Sub[], payload: PushPayload): Promise<{ sent: number; expired: string[] }> {
  if (!ready()) return { sent: 0, expired: [] };
  const expired: string[] = [];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      if (!isAllowedPushEndpoint(s.endpoint)) {
        expired.push(s.endpoint);
        return;
      }
      const target: PushSubscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
      try {
        await sendNotification(target, JSON.stringify(payload), { TTL: 60 * 60 * 24, timeout: 8000 });
        sent++;
      } catch (error) {
        const code = (error as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) expired.push(s.endpoint);
        else console.error("[push] ส่งไม่สำเร็จ", code);
      }
    }),
  );
  return { sent, expired };
}

/**
 * ส่งการแจ้งเตือนที่ค้างอยู่ทั้งหมด (Push) และอีเมลสรุปเรื่องสำคัญที่ยังไม่อ่านเกิน 24 ชม.
 * ต้องมี SUPABASE_SECRET_KEY ฝั่งเซิร์ฟเวอร์ — ไม่มีก็ข้ามเงียบๆ (กระดิ่งในแอปยังทำงาน)
 */
export async function dispatchNotifications(): Promise<{ pushed: number; emailed: number }> {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret || !SUPABASE_URL) return { pushed: 0, emailed: 0 };
  const admin = createSupabase(SUPABASE_URL, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  let pushed = 0;
  const batch = await admin.rpc("take_push_batch");
  if (batch.error) console.error("[push] take_push_batch", batch.error.message);
  const pushRows = (batch.data ?? []) as (Sub & { body: string; url: string; unread: number })[];
  const expiredAll: string[] = [];
  await Promise.allSettled(
    pushRows.map(async (row) => {
      const result = await sendPush([row], { body: row.body, url: row.url, badge: Number(row.unread) });
      pushed += result.sent;
      expiredAll.push(...result.expired);
    }),
  );
  if (expiredAll.length) {
    await admin.from("push_subscriptions").delete().in("endpoint", [...new Set(expiredAll)]);
  }

  let emailed = 0;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (key && from) {
    const emails = await admin.rpc("take_email_batch");
    const mailRows = (emails.data ?? []) as { email: string; bodies: string[] }[];
    await Promise.allSettled(
      mailRows.map(async (mail) => {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            from,
            to: mail.email,
            subject: APP.emailSubject,
            text: APP.emailBody(mail.bodies),
          }),
        });
        if (res.ok) emailed++;
        else console.error("[email] ส่งไม่สำเร็จ", res.status);
      }),
    );
  }
  return { pushed, emailed };
}

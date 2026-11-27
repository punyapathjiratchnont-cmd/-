import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import { SUPABASE_URL } from "@/lib/supabase/config";

export type PushPayload = { body: string; url: string; badge?: number };
type Sub = { endpoint: string; p256dh: string; auth: string };

function ready(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  return true;
}

/** ส่งถึงอุปกรณ์ทีละเครื่อง คืน endpoint ที่หมดอายุแล้ว (ควรลบทิ้ง) */
export async function sendPush(subs: Sub[], payload: PushPayload): Promise<{ sent: number; expired: string[] }> {
  if (!ready()) return { sent: 0, expired: [] };
  const expired: string[] = [];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      const target: PushSubscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
      try {
        await sendNotification(target, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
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
  for (const row of (batch.data ?? []) as (Sub & { body: string; url: string; unread: number })[]) {
    const result = await sendPush([row], { body: row.body, url: row.url, badge: Number(row.unread) });
    pushed += result.sent;
    if (result.expired.length) await admin.from("push_subscriptions").delete().in("endpoint", result.expired);
  }

  let emailed = 0;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (key && from) {
    const emails = await admin.rpc("take_email_batch");
    for (const mail of (emails.data ?? []) as { email: string; bodies: string[] }[]) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: mail.email,
          subject: "มีเรื่องรอคุณในงานทีม",
          text: `เรื่องที่ยังไม่ได้เปิดดู:\n\n${mail.bodies.map((b) => `• ${b}`).join("\n")}\n\nเปิดแอปเพื่อดูรายละเอียด`,
        }),
      });
      if (res.ok) emailed++;
      else console.error("[email] ส่งไม่สำเร็จ", res.status);
    }
  }
  return { pushed, emailed };
}

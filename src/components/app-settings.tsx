"use client";

import { useEffect, useState, useTransition } from "react";
import { savePushSubscription, sendTestPush } from "@/app/work/actions";
import { isIosSafari } from "@/components/app-client";
import { buttonClass, secondaryButtonClass } from "@/components/ui-classes";

const toKey = (base64: string) => {
  const raw = atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** ติดตั้งแอป + เปิดการแจ้งเตือนบนเครื่องนี้ + ส่งทดสอบ */
export function AppSettings() {
  const [installable, setInstallable] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    const sync = () => setInstallable(Boolean(window.__installPrompt));
    window.addEventListener("calender:installable", sync);
    // อ่านความสามารถของเครื่องหลังแสดงผลครั้งแรก (ฝั่งเซิร์ฟเวอร์ไม่รู้)
    const read = setTimeout(() => {
    sync();
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
    setIos(isIosSafari());
    setPermission("Notification" in window && "serviceWorker" in navigator && "PushManager" in window ? Notification.permission : "unsupported");
    }, 0);
    return () => {
      clearTimeout(read);
      window.removeEventListener("calender:installable", sync);
    };
  }, []);

  const enablePush = () =>
    start(async () => {
      setMessage("");
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) return setMessage("ระบบแจ้งเตือนยังไม่ได้ตั้งค่า");
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") return setMessage("ไม่ได้รับอนุญาต เปิดได้ที่การตั้งค่าของเบราว์เซอร์");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }));
      const json = sub.toJSON();
      const saved = await savePushSubscription({ endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" });
      setMessage(saved.error ?? saved.message ?? "");
    });

  const box = "flex flex-col gap-3 rounded-2xl bg-surface p-4";
  return (
    <>
      <section className={box}>
        <h2 className="text-base font-bold">ติดตั้งแอป</h2>
        {standalone ? (
          <p className="text-sm text-done">ติดตั้งแล้ว</p>
        ) : installable ? (
          <button
            type="button"
            className={buttonClass}
            onClick={async () => {
              await window.__installPrompt?.prompt();
              window.__installPrompt = null;
              setInstallable(false);
            }}
          >
            ติดตั้งแอป
          </button>
        ) : ios ? (
          <p className="text-sm">แตะปุ่มแชร์ของ Safari แล้วเลือก “เพิ่มไปยังหน้าจอโฮม” (iOS 16.4 ขึ้นไป)</p>
        ) : (
          <p className="text-sm text-ink-2">เปิดด้วย Chrome, Edge หรือ Safari แล้วใช้เมนู “ติดตั้งแอป / เพิ่มไปยังหน้าจอหลัก”</p>
        )}
      </section>

      <section className={box}>
        <h2 className="text-base font-bold">แจ้งเตือนบนเครื่องนี้</h2>
        <p className="text-sm text-ink-2">
          จะได้รับเมื่อมีคนมอบงาน ขอเลื่อน ส่งตรวจ สะกิด ขอให้ช่วย พูดถึงคุณ และเตือนงานใกล้ครบกำหนด
        </p>
        {permission === "unsupported" ? (
          <p className="text-sm">{ios && !standalone ? "บน iPhone ต้องติดตั้งแอปก่อน จึงจะเปิดการแจ้งเตือนได้" : "เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน"}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={enablePush} className={buttonClass}>
              {permission === "granted" ? "เชื่อมเครื่องนี้อีกครั้ง" : "เปิดการแจ้งเตือน"}
            </button>
            {permission === "granted" ? (
              <button
                type="button"
                disabled={pending}
                className={secondaryButtonClass}
                onClick={() =>
                  start(async () => {
                    const r = await sendTestPush();
                    setMessage(r.error ?? r.message ?? "");
                  })
                }
              >
                ส่งแจ้งเตือนทดสอบ
              </button>
            ) : null}
          </div>
        )}
        {message ? <p role="status" className="text-[13px] text-ink-2">{message}</p> : null}
      </section>
    </>
  );
}

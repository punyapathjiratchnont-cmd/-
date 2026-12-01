// Service worker: แคชโครงแอปให้เปิดเร็ว อ่านหน้าล่าสุดได้ตอนออฟไลน์ และรับแจ้งเตือน (Web Push)
const VERSION = "v3";
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(["/icon-192.png", "/icon-512.png"]).catch(() => {})));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
  if (event.data === "CLEAR_PAGES") event.waitUntil(caches.delete(PAGES));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  // ไฟล์คงที่ (ชื่อไฟล์เปลี่ยนตามเวอร์ชัน): ใช้ของในแคชก่อน
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icon-")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(STATIC).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }

  // หน้าเว็บ: ดึงใหม่ก่อน ถ้าเน็ตหลุดใช้หน้าล่าสุดที่เคยเปิด
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const cc = res.headers.get("cache-control") || "";
          if (res.ok && res.type === "basic" && !cc.includes("no-store") && !cc.includes("private")) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(PAGES);
          return (
            (await cache.match(req)) ||
            (await cache.match("/my")) ||
            new Response(
              '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ออฟไลน์</title><body style="font-family:sans-serif;padding:24px;background:#eeebda;color:#282b4a"><h1>ออฟไลน์อยู่</h1><p>หน้านี้ยังไม่เคยเปิดในเครื่องนี้ ลองใหม่เมื่อต่อเน็ตได้</p>',
              { headers: { "Content-Type": "text/html; charset=utf-8" } },
            )
          );
        }),
    );
  }
});

self.addEventListener("push", (event) => {
  let data = { body: "มีความเคลื่อนไหวในงานทีม", url: "/notifications", badge: 0 };
  try {
    data = { ...data, ...event.data.json() };
  } catch {}
  event.waitUntil(
    Promise.all([
      self.registration.showNotification("งานทีม", {
        body: data.body,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        data: { url: data.url },
      }),
      data.badge && self.navigator.setAppBadge ? self.navigator.setAppBadge(data.badge).catch(() => {}) : null,
    ]),
  );
});

// แตะแจ้งเตือน → เปิดตรงงานนั้นเลย (ตรวจ same-origin ป้องกันลิงก์ภายนอก)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let url = new URL("/notifications", self.location.origin).href;
  try {
    const parsed = new URL(event.notification.data?.url || "/notifications", self.location.origin);
    if (parsed.origin === self.location.origin) url = parsed.href;
  } catch {}
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        return open
          .navigate(url)
          .then((c) => (c || open).focus())
          .catch(() => self.clients.openWindow(url));
      }
      return self.clients.openWindow(url);
    }),
  );
});

"use client";

import { createBrowserClient } from "@supabase/ssr";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import type { Toast } from "@/lib/toast";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window {
    __installPrompt?: InstallEvent | null;
  }
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIosSafari = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);

const banner = "fixed inset-x-3 z-40 flex items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-lg sm:left-auto sm:right-5 sm:w-96";

/**
 * งานเบื้องหลังของแอปทั้งหมด:
 * service worker + แถบเวอร์ชันใหม่ / ออฟไลน์ / แนะนำติดตั้ง, อัปเดตสด (Realtime), ตัวเลขบนไอคอน และคีย์ลัด
 */
export function AppClient({ unread, userId }: { unread: number; userId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [offline, setOffline] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [install, setInstall] = useState<"android" | "ios" | null>(null);
  // ข้อความผูกกับหน้าที่เกิด เปลี่ยนหน้าแล้วหายเอง
  const [notice, setNotice] = useState<{ path: string; text: string } | null>(null);

  // ---------- แถบผลชั่วคราว (เลิกทำ / ลองใหม่) ค้างไว้ 6 วินาที ----------
  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onToast = (e: Event) => {
      clearTimeout(timer);
      setToast((e as CustomEvent<Toast>).detail);
      timer = setTimeout(() => setToast(null), 6000);
    };
    window.addEventListener("calender:toast", onToast);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("calender:toast", onToast);
    };
  }, []);

  // ---------- service worker ----------
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!reloading) {
        reloading = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const next = reg.installing;
        next?.addEventListener("statechange", () => {
          if (next.state === "installed" && navigator.serviceWorker.controller) setWaiting(next);
        });
      });
    });
  }, []);

  // ออกจากระบบแล้ว ล้างหน้าที่แคชไว้ ไม่ให้คนต่อไปในเครื่องเดียวกันเห็น
  useEffect(() => {
    if (!userId) navigator.serviceWorker?.controller?.postMessage("CLEAR_PAGES");
  }, [userId]);

  // ---------- ออฟไลน์ ----------
  useEffect(() => {
    const sync = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) delete document.documentElement.dataset.offline;
      else document.documentElement.dataset.offline = "true";
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  // ---------- แนะนำติดตั้ง: ไม่เด้งครั้งแรก แสดงตั้งแต่ครั้งที่สอง ----------
  useEffect(() => {
    if (isStandalone()) return;
    let visits = 0;
    let dismissed = false;
    try {
      visits = Number(localStorage.getItem("calender:visits") ?? 0) + 1;
      localStorage.setItem("calender:visits", String(visits));
      dismissed = localStorage.getItem("calender:install-dismissed") === "1";
    } catch {
      return;
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__installPrompt = e as InstallEvent;
      window.dispatchEvent(new Event("calender:installable"));
      if (visits >= 2 && !dismissed) setInstall("android");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const ios = setTimeout(() => {
      if (visits >= 2 && !dismissed && isIosSafari()) setInstall("ios");
    }, 0);
    return () => {
      clearTimeout(ios);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  // ---------- ตัวเลขค้างอ่านบนไอคอนแอปและแท็บ ----------
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (unread) nav.setAppBadge?.(unread).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});
    const base = document.title.replace(/^\(\d+\+?\) /, "");
    document.title = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
  }, [unread, pathname]);

  // ---------- อัปเดตสด ----------
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  useEffect(() => {
    if (!userId || !SUPABASE_URL) return;
    const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 600);
    };
    const channel = supabase.channel("team-changes");
    for (const table of ["tasks", "comments", "notifications", "checklist_items", "task_participants", "daily_updates", "help_requests"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, (payload) => {
        const row = (payload.new ?? payload.old) as { id?: string; task_id?: string };
        const open = pathRef.current.match(/^\/task\/([\w-]+)/)?.[1];
        // คนอื่นแก้งานที่กำลังเปิดอยู่ → บอกก่อน ไม่ทับเงียบๆ
        if (open && (row.id === open || row.task_id === open) && table === "tasks") setNotice({ path: pathRef.current, text: "มีคนอัปเดตงานนี้เมื่อสักครู่" });
        refreshSoon();
      });
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [userId, router]);

  // ---------- คีย์ลัด: N งานใหม่, / ค้นหา, G แล้ว M งานของฉัน, Esc ปิดแผง ----------
  useEffect(() => {
    let lastG = 0;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        const input = document.getElementById("new-task");
        if (input) input.focus();
        else router.push("/my?new=1");
      } else if (e.key === "/") {
        e.preventDefault();
        const input = document.getElementById("search-input");
        if (input) input.focus();
        else router.push("/search");
      } else if (key === "g") {
        lastG = Date.now();
      } else if (key === "m" && Date.now() - lastG < 1000) {
        router.push("/my");
      } else if (e.key === "Escape" && pathRef.current.startsWith("/task/")) {
        router.back();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const dismissInstall = () => {
    setInstall(null);
    try {
      localStorage.setItem("calender:install-dismissed", "1");
    } catch {}
  };

  return (
    <>
      {offline ? (
        <div role="status" className={`${banner} top-3 bg-ink text-app`}>
          ออฟไลน์ ข้อมูลอาจไม่ใช่ล่าสุด แก้ไขได้เมื่อกลับมาออนไลน์
        </div>
      ) : null}
      {notice?.path === pathname ? (
        <div role="status" className={`${banner} top-3 bg-pending-soft text-ink`}>
          <span className="flex-1">{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="min-h-11 px-2 font-semibold">ปิด</button>
        </div>
      ) : null}
      {toast ? (
        <div role="status" className={`${banner} bottom-[calc(96px+env(safe-area-inset-bottom))] sm:bottom-5 ${toast.tone === "error" ? "bg-danger text-white" : "bg-ink text-app"}`}>
          <span className="flex-1">{toast.text}</span>
          {toast.action ? (
            <button
              type="button"
              className="min-h-11 px-2 font-semibold underline"
              onClick={() => {
                toast.action?.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
      {waiting ? (
        <button
          type="button"
          onClick={() => waiting.postMessage("SKIP_WAITING")}
          className={`${banner} bottom-[calc(96px+env(safe-area-inset-bottom))] bg-brand text-left font-semibold text-white sm:bottom-5`}
        >
          มีเวอร์ชันใหม่ แตะเพื่ออัปเดต
        </button>
      ) : null}
      {install && !waiting ? (
        <div className={`${banner} bottom-[calc(96px+env(safe-area-inset-bottom))] bg-surface sm:bottom-5`}>
          <span className="flex-1">
            {install === "ios" ? "ติดตั้งเป็นแอป: แตะปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”" : "ติดตั้งเป็นแอปเพื่อเปิดเร็วและรับแจ้งเตือน"}
          </span>
          {install === "android" ? (
            <button
              type="button"
              className="min-h-11 rounded-[10px] bg-brand px-3 font-semibold text-white"
              onClick={async () => {
                await window.__installPrompt?.prompt();
                window.__installPrompt = null;
                setInstall(null);
              }}
            >
              ติดตั้งแอป
            </button>
          ) : null}
          <button type="button" aria-label="ปิด" onClick={dismissInstall} className="size-11 text-ink-3">×</button>
        </div>
      ) : null}
    </>
  );
}

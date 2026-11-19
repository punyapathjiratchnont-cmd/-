import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "แดชบอร์ด | Calender" };

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <Suspense fallback={<p className="opacity-60">กำลังโหลด…</p>}>
        <Welcome />
      </Suspense>
    </main>
  );
}

async function Welcome() {
  // ตรวจสิทธิ์จริงที่นี่ (proxy.ts เป็นแค่ด่านแรก)
  const user = await getCurrentUser();
  return (
    <div className="flex flex-col gap-2">
      <h1 className="font-display text-5xl leading-tight">สวัสดี {user.name}</h1>
      <p className="font-label text-xl uppercase tracking-wide">{user.email}</p>
    </div>
  );
}

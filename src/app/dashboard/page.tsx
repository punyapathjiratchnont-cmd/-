import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "แดชบอร์ด | Calender" };

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <Suspense fallback={<p className="text-zinc-500">กำลังโหลด…</p>}>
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
      <h1 className="text-3xl font-semibold tracking-tight">สวัสดี {user.name}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">ล็อคอินด้วย {user.email}</p>
    </div>
  );
}

import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight">ยินดีต้อนรับสู่ Calender</h1>
      <p className="text-lg leading-8 text-zinc-600 dark:text-zinc-400">
        โปรเจกต์พร้อมสำหรับการพัฒนาและ deploy บน Vercel พร้อมระบบล็อคอินด้วย Google
        เริ่มแก้ไขหน้านี้ได้ที่ <code className="font-mono text-[0.9em]">src/app/page.tsx</code>
      </p>
      <div>
        <Link
          href="/dashboard"
          className="inline-flex h-11 items-center rounded-full bg-foreground px-6 font-medium text-background transition-opacity hover:opacity-80"
        >
          ไปที่แดชบอร์ด
        </Link>
      </div>
    </main>
  );
}

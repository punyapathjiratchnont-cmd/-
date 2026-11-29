import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-app px-4 py-12 text-center text-ink">
      <div className="ui-fade-up flex max-w-md flex-col items-center gap-4 rounded-3xl border border-line bg-surface p-8 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="Calender" className="size-16 rounded-2xl shadow-xs" />
        <p className="text-xs font-bold uppercase tracking-widest text-ink-2">404 · ไม่พบหน้านี้</p>
        <h1 className="text-2xl font-bold">หลงทางแล้วหรือเปล่า?</h1>
        <p className="text-sm text-ink-2">หน้านี้อาจถูกย้ายหรือไม่มีอยู่แล้ว กลับไปเริ่มต้นที่หน้าแรกได้เลย</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link
            href="/stats"
            className="inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-sm font-semibold text-on-brand transition hover:opacity-90"
          >
            กลับหน้าแรก
          </Link>
          <Link
            href="/todo"
            className="inline-flex h-11 items-center justify-center rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink transition hover:bg-subtle"
          >
            ไปหน้า To-do list
          </Link>
        </div>
      </div>
    </main>
  );
}

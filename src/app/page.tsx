import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      {/* บล็อก midnight indigo */}
      <section className="flex flex-1 flex-col justify-between gap-16 bg-indigo px-6 py-16 text-cream sm:px-12">
        <h1 className="font-display text-6xl lowercase leading-[1.05] sm:text-8xl">
          plan your
          <br />
          days with
          <br />
          calm.
        </h1>
        <div className="flex items-end justify-between gap-6">
          <span className="font-label text-3xl uppercase tracking-wide">#EEEBDA</span>
          <Link
            href="/dashboard"
            className="font-label rounded-full bg-cream px-8 py-3 text-lg uppercase tracking-wide text-indigo transition-opacity hover:opacity-85"
          >
            เริ่มใช้งาน
          </Link>
        </div>
      </section>

      {/* บล็อก vanilla cream */}
      <section className="flex flex-col justify-between gap-12 bg-cream px-6 py-16 text-indigo sm:px-12">
        <h2 className="font-display text-5xl lowercase leading-[1.05] sm:text-7xl">
          vanilla
          <br />
          cream.
        </h2>
        <div className="flex flex-col gap-3">
          <span className="font-label text-3xl uppercase tracking-wide">#282B4A</span>
          <p className="max-w-lg leading-8">
            พร้อมสำหรับการพัฒนาและ deploy บน Vercel พร้อมล็อคอินด้วย Google —
            แก้ไขหน้านี้ได้ที่ <code className="font-mono text-[0.9em]">src/app/page.tsx</code>
          </p>
        </div>
      </section>
    </main>
  );
}

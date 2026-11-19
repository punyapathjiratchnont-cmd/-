"use client";

import Link from "next/link";
import { useT } from "@/hooks/use-settings";

export function Home() {
  const t = useT();
  const features = [
    { no: "01", title: t("home.f1.title"), body: t("home.f1.body") },
    { no: "02", title: t("home.f2.title"), body: t("home.f2.body") },
    { no: "03", title: t("home.f3.title"), body: t("home.f3.body") },
  ];

  return (
    <main className="flex flex-1 flex-col">
      <section className="bg-indigo px-6 py-16 text-cream sm:px-12 sm:py-28">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <h1 className="font-display text-6xl lowercase leading-[1.15] sm:text-8xl">
            {t("home.h1")
              .split("\n")
              .map((line, i) => (
                <span key={i} className="block">
                  {line}
                </span>
              ))}
          </h1>
          <div className="flex flex-col items-start gap-6">
            <p className="text-lg leading-8">{t("home.lead")}</p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/calendar"
                className="flex min-h-12 items-center rounded-full bg-cream px-8 text-lg font-medium text-indigo transition-opacity hover:opacity-85"
              >
                {t("home.openCalendar")}
              </Link>
              <Link
                href="/tasks"
                className="flex min-h-12 items-center rounded-full border-2 border-cream px-8 text-lg font-medium transition-colors hover:bg-cream hover:text-indigo"
              >
                {t("home.openTasks")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="px-6 py-14 sm:px-12 sm:py-20">
        <ul className="mx-auto grid max-w-6xl gap-px border border-indigo bg-indigo sm:grid-cols-3">
          {features.map((f) => (
            <li key={f.no} className="flex flex-col gap-4 bg-cream p-6 sm:p-8">
              <span className="font-label text-lg tracking-wide">{f.no}</span>
              <h2 className="font-display text-3xl lowercase leading-tight">{f.title}</h2>
              <p className="leading-7">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

"use client";

import { BackupPanel } from "@/components/backup-panel";
import { useSettings, useT, type Theme } from "@/hooks/use-settings";
import type { Lang, TKey } from "@/lib/i18n";

const LANGS: { value: Lang; label: string }[] = [
  { value: "th", label: "ไทย" },
  { value: "en", label: "English" },
];

// swatch: [พื้น, ตัวอักษร] ของแต่ละธีม ใช้โชว์ตัวอย่างสีบนปุ่ม (ค่าคงที่ ไม่เปลี่ยนตามธีมที่ใช้อยู่)
const THEMES: { value: Theme; label: TKey; desc: TKey; swatch: [string, string] }[] = [
  { value: "day", label: "settings.theme.day", desc: "settings.theme.dayDesc", swatch: ["#f3f4f0", "#151c22"] },
  { value: "night", label: "settings.theme.night", desc: "settings.theme.nightDesc", swatch: ["#151c22", "#f3f4f0"] },
  {
    value: "auto",
    label: "settings.theme.auto",
    desc: "settings.theme.autoDesc",
    swatch: ["linear-gradient(135deg, #f3f4f0 50%, #151c22 50%)", "#8a8aa0"],
  },
];

function Swatch({ bg, fg }: { bg: string; fg: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-indigo"
      style={{ background: bg }}
    >
      <span className="m-auto font-label text-lg leading-none" style={{ color: fg }}>
        Aa
      </span>
    </span>
  );
}

const choice = (active: boolean) =>
  `flex w-full items-center gap-4 rounded-2xl border-2 border-indigo p-4 text-left transition-colors ${
    active ? "bg-indigo text-cream" : "hover:bg-cream-dark"
  }`;

export function SettingsPanel() {
  const { settings, update } = useSettings();
  const t = useT();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-10">
      <h1 className="font-display text-7xl lowercase leading-none sm:text-8xl">{t("settings.title")}</h1>

      <section aria-labelledby="lang-heading" className="flex flex-col gap-4">
        <div>
          <h2 id="lang-heading" className="text-xl font-semibold">
            {t("settings.language")}
          </h2>
          <p className="opacity-70">{t("settings.languageDesc")}</p>
        </div>
        <div role="radiogroup" aria-labelledby="lang-heading" className="grid grid-cols-2 gap-3">
          {LANGS.map((l) => {
            const active = settings.lang === l.value;
            return (
              <button
                key={l.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update({ lang: l.value })}
                className={`${choice(active)} min-h-16 justify-center text-lg font-medium`}
              >
                {l.label}
                {active ? <span aria-hidden="true">✓</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="theme-heading" className="flex flex-col gap-4">
        <div>
          <h2 id="theme-heading" className="text-xl font-semibold">
            {t("settings.theme")}
          </h2>
          <p className="opacity-70">{t("settings.themeDesc")}</p>
        </div>
        <div role="radiogroup" aria-labelledby="theme-heading" className="flex flex-col gap-3">
          {THEMES.map((th) => {
            const active = settings.theme === th.value;
            return (
              <button
                key={th.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update({ theme: th.value })}
                className={choice(active)}
              >
                <Swatch bg={th.swatch[0]} fg={th.swatch[1]} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-lg font-medium">{t(th.label)}</span>
                  <span className="opacity-70">{t(th.desc)}</span>
                </span>
                {active ? <span aria-hidden="true">✓</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      <p className="text-sm opacity-60">{t("settings.saved")}</p>

      <div className="border-t-2 border-indigo pt-10">
        <BackupPanel />
      </div>
    </div>
  );
}

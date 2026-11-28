"use client";

import { Button } from "@/components/ui/button";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { SECTION, THEME } from "@/lib/th";

type Theme = keyof typeof THEME;
const KEY = "calender:settings";

function readTheme(raw: string | null): Theme {
  try {
    const t = JSON.parse(raw ?? "{}").theme;
    return t === "night" || t === "auto" ? t : "day";
  } catch {
    return "day";
  }
}

/** ธีมกลางวัน / กลางคืน / ตามเครื่อง (จำไว้ในเครื่องนี้) */
export function ThemeSetting() {
  const [raw, setRaw] = useLocalStorage(KEY);
  const current = readTheme(raw);
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <h2 className="text-base font-bold">{SECTION.theme}</h2>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(THEME) as Theme[]).map((theme) => (
          <Button
            key={theme}
            type="button"
            variant={current === theme ? "default" : "secondary"}
            aria-pressed={current === theme}
            onClick={() => {
              setRaw(JSON.stringify({ theme }));
              document.documentElement.dataset.theme = theme;
            }}
          >
            {THEME[theme]}
          </Button>
        ))}
      </div>
    </section>
  );
}

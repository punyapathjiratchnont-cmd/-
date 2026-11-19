"use client";

import { useCallback, useMemo } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { translate, type Lang, type TKey } from "@/lib/i18n";
import { parseJson } from "@/lib/tasks";

export type Theme = "day" | "night" | "auto";
export type Settings = { lang: Lang; theme: Theme };

export const SETTINGS_KEY = "calender:settings";
const DEFAULTS: Settings = { lang: "th", theme: "day" };

/** การตั้งค่าของเว็บ (ภาษา + ธีม) — เก็บใน localStorage ใช้ร่วมทุกหน้า ไม่ผูกกับผู้ใช้ */
export function useSettings() {
  const [raw, setRaw] = useLocalStorage(SETTINGS_KEY);
  const settings = useMemo<Settings>(
    () => ({ ...DEFAULTS, ...parseJson<Partial<Settings>>(raw, {}) }),
    [raw],
  );

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setRaw((prev) => JSON.stringify({ ...DEFAULTS, ...parseJson<Partial<Settings>>(prev, {}), ...patch }));
      // ใช้กับหน้าที่เปิดอยู่ทันที (ตอนโหลดหน้าครั้งแรก สคริปต์ใน layout เป็นคนตั้งค่าเอง จึงไม่กะพริบ)
      if (patch.theme) document.documentElement.dataset.theme = patch.theme;
      if (patch.lang) document.documentElement.lang = patch.lang;
    },
    [setRaw],
  );

  return { settings, update };
}

/** ฟังก์ชันแปลข้อความตามภาษาที่ตั้งไว้: const t = useT(); t("nav.tasks"); t("cal.cellTasks", { n: 2, p: 1 }) */
export function useT() {
  const { settings } = useSettings();
  const lang = settings.lang;
  return useCallback(
    (key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );
}

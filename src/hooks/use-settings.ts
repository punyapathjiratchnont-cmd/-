"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { translate, type Lang, type TKey } from "@/lib/i18n";
import { parseJson } from "@/lib/tasks";

export type Theme = "day" | "night" | "auto";
export type Settings = { lang: Lang; theme: Theme };

export const SETTINGS_KEY = "calender:settings";
const DEFAULTS: Settings = { lang: "th", theme: "day" };
const VALID_LANGS = new Set<Lang>(["th", "en"]);
const VALID_THEMES = new Set<Theme>(["day", "night", "auto"]);

function sanitizeSettings(raw: string | null): Settings {
  const parsed = parseJson<Partial<Settings> | null>(raw, null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULTS;
  return {
    lang: VALID_LANGS.has(parsed.lang as Lang) ? (parsed.lang as Lang) : DEFAULTS.lang,
    theme: VALID_THEMES.has(parsed.theme as Theme) ? (parsed.theme as Theme) : DEFAULTS.theme,
  };
}

/** การตั้งค่าของเว็บ (ภาษา + ธีม) — เก็บใน localStorage ใช้ร่วมทุกหน้า ไม่ผูกกับผู้ใช้ */
export function useSettings() {
  const [raw, setRaw] = useLocalStorage(SETTINGS_KEY);
  const settings = useMemo<Settings>(() => sanitizeSettings(raw), [raw]);

  // ซิงก์กับ <html> เมื่อเปลี่ยนค่าจากแท็บอื่นด้วย
  useEffect(() => {
    if (raw === null) return;
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.lang;
  }, [raw, settings.lang, settings.theme]);

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setRaw((prev) => JSON.stringify({ ...sanitizeSettings(prev), ...patch }));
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

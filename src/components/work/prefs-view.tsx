"use client";

import { savePrefs } from "@/app/work/actions";
import { ZForm } from "@/components/zform";
import { usePrefs } from "@/hooks/use-work";
import { ACTION, FIELD, PREF_LABELS, SECTION, TEXT } from "@/lib/th";

/** เลือกประเภทแจ้งเตือนที่จะเด้ง + ช่วงห้ามรบกวน */
export function PrefsView() {
  const prefs = usePrefs();
  const types = Object.keys(PREF_LABELS) as (keyof typeof PREF_LABELS)[];
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <h2 className="text-base font-bold">{SECTION.prefs}</h2>
      <p className="text-[13px] text-ink-2">{TEXT.prefsNote}</p>
      <ZForm
        key={JSON.stringify(prefs)}
        schema="prefs"
        action={savePrefs}
        defaults={{
          ...Object.fromEntries(types.map((t) => [`pref_${t}`, !prefs.off.includes(t)])),
          quietStart: prefs.quietStart,
          quietEnd: prefs.quietEnd,
        }}
        fields={[
          ...types.map((t) => ({ name: `pref_${t}`, label: PREF_LABELS[t], type: "checkbox" as const })),
          { name: "quietStart", label: `${SECTION.quiet}: ${FIELD.quietFrom}`, type: "time" as const },
          { name: "quietEnd", label: `${SECTION.quiet}: ${FIELD.quietTo}`, type: "time" as const },
        ]}
        submit={ACTION.save}
      />
    </section>
  );
}

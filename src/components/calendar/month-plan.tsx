"use client";

import { useState } from "react";
import { createTopic, deleteTopic, updateTopic } from "@/app/calendar/actions";
import { Button } from "@/components/ui/button";
import { ActionButton, ZForm } from "@/components/zform";
import type { MonthTopic } from "@/lib/calendar";
import { CAL } from "@/lib/th";

/** แผนใหญ่ของเดือนที่กำลังดู: หัวข้อสั้น ๆ ไม่มีวันที่หรือรายละเอียด */
export function MonthPlan({ teamId, month, label, topics }: { teamId: string; month: string; label: string; topics: MonthTopic[] }) {
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section aria-label={`${CAL.plan} ${label}`} className="ui-fade-up flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-xs transition-shadow duration-200 hover:shadow-sm sm:p-4">
      <h2 className="text-lg font-bold">
        {CAL.plan} {label}
      </h2>

      {topics.length ? (
        <ul className="flex flex-col gap-1.5">
          {topics.map((t) => (
            <li key={t.id} className="rounded-xl bg-subtle px-3 py-2">
              {editing === t.id ? (
                <div className="flex flex-col gap-2">
                  <ZForm
                    schema="updateTopic"
                    action={updateTopic}
                    fields={[{ name: "title", label: CAL.planTitle, maxLength: 200, hideLabel: true }]}
                    hidden={{ id: t.id }}
                    defaults={{ title: t.title }}
                    submit={CAL.save}
                    layout="inline"
                    onDone={() => setEditing(null)}
                  />
                  <div className="flex gap-2">
                    <ActionButton action={deleteTopic} values={{ id: t.id }} variant="outline" size="sm" className="text-danger" confirm={CAL.confirmTopic(t.title)}>
                      {CAL.deleteTopic}
                    </ActionButton>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>
                      {CAL.cancel}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 break-words text-sm font-semibold">{t.title}</p>
                  {t.profiles?.display_name ? <span className="max-w-32 shrink-0 truncate text-xs text-ink-2">{t.profiles.display_name}</span> : null}
                  <Button type="button" variant="ghost" size="sm" aria-label={`${CAL.edit}: ${t.title}`} onClick={() => setEditing(t.id)}>
                    {CAL.edit}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-2">{CAL.noTopics}</p>
      )}

      <ZForm
        key={month}
        schema="createTopic"
        action={createTopic}
        fields={[{ name: "title", label: CAL.planTitle, placeholder: CAL.planExample, maxLength: 200, hideLabel: true }]}
        hidden={{ teamId, month }}
        defaults={{ title: "" }}
        submit={CAL.addTopic}
        layout="inline"
        reset
      />
    </section>
  );
}

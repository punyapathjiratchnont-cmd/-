"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { addPlanComment, setPlanWatch } from "@/app/goals/actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { useAction } from "@/hooks/use-action";
import { browserDb } from "@/hooks/use-work";
import type { PlanData } from "@/lib/plan-data";
import { FORMER, PLAN_TALK } from "@/lib/th";
import { cn } from "@/lib/utils";

type Entity = "project" | "goal";
type PlanComment = { id: string; body: string; created_by: string | null; created_at: string };

async function fetchTalk(entity: Entity, id: string, me: string) {
  const db = browserDb();
  const [comments, watch] = await Promise.all([
    db.from("plan_comments").select("id, body, created_by, created_at").eq("entity", entity).eq("entity_id", id).order("created_at").limit(200),
    me
      ? db.from("plan_watchers").select("user_id").eq("entity_id", id).eq("user_id", me)
      : Promise.resolve({ data: [] }),
  ]);
  return { comments: (comments.data ?? []) as PlanComment[], watching: Boolean(watch.data?.length), ready: !comments.error };
}

const when = (iso: string) => new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

/** คอมเมนต์ในโปรเจกต์/เป้าหมาย: พิมพ์ @ชื่อ เพื่อพูดถึง (คนนั้นได้แจ้งเตือนและติดตามอัตโนมัติ) */
export function PlanComments({ entity, id, data }: { entity: Entity; id: string; data: PlanData }) {
  const qc = useQueryClient();
  const key = ["planTalk", id, data.me];
  const talk = useQuery({ queryKey: key, queryFn: () => fetchTalk(entity, id, data.me), refetchInterval: 30_000 });
  const [body, setBody] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const send = useAction(addPlanComment, { onDone: () => (setBody(""), refresh()) });
  const watch = useAction(setPlanWatch, { onDone: refresh });
  const nameOf = (uid: string | null) => data.members.find((m) => m.id === uid)?.name ?? FORMER;
  const others = data.members.filter((m) => m.id !== data.me);

  if (talk.data && !talk.data.ready) return <p className="text-sm text-ink-2">{PLAN_TALK.notReady}</p>;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (body.trim()) send.mutate({ teamId: data.teamId, entity, entityId: id, body: body.trim() });
  };

  return (
    <section aria-label={PLAN_TALK.title} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold">{PLAN_TALK.title}</h2>
        <Button
          type="button"
          variant={talk.data?.watching ? "default" : "outline"}
          aria-pressed={Boolean(talk.data?.watching)}
          className="ml-auto min-h-11"
          disabled={watch.isPending || !talk.data}
          onClick={() => watch.mutate({ entity, entityId: id, watching: !talk.data?.watching })}
        >
          {talk.data?.watching ? PLAN_TALK.watching : PLAN_TALK.watch}
        </Button>
      </div>
      {talk.data?.comments.length ? (
        <ul className="flex flex-col gap-2">
          {talk.data.comments.map((c) => (
            <li key={c.id} className="rounded-xl bg-subtle px-3 py-2">
              <p className="text-sm text-ink-2">
                <span className="font-semibold text-ink">{nameOf(c.created_by)}</span> · {when(c.created_at)}
              </p>
              <p className="whitespace-pre-wrap break-words text-[15px]">{c.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-ink-2">{PLAN_TALK.empty}</p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-2">
        <textarea aria-label={PLAN_TALK.write} placeholder={PLAN_TALK.write} rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} className={cn(inputClass, "py-2")} />
        {others.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-ink-2">{PLAN_TALK.mention}</span>
            {others.map((m) => (
              <Button key={m.id} type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${m.name} `)}>
                @{m.name}
              </Button>
            ))}
          </div>
        ) : null}
        <Button type="submit" className="min-h-11 self-end" disabled={!body.trim() || send.isPending}>
          {PLAN_TALK.send}
        </Button>
      </form>
    </section>
  );
}

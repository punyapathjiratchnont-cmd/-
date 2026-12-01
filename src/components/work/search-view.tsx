"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { groupClass } from "@/components/team-ui";
import { TaskRow } from "@/components/work/task-row";
import { browserDb, useWork } from "@/hooks/use-work";
import { EMPTY_FILTERS, searchTasks, type SearchFilters } from "@/lib/search";
import { FIELD, PRIORITY, SEARCH, STATUS, TEXT } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { compareWork, todayKey, type Status } from "@/lib/work";

type SavedView = { id: string; name: string; filters: Partial<SearchFilters>; shared: boolean; created_by: string | null };

/** มุมมองเริ่มต้นของทุกคน (ไม่ต้องบันทึก) */
const DEFAULT_VIEWS: { name: string; filters: Partial<SearchFilters> }[] = [
  { name: SEARCH.myWeek, filters: { owner: "me", due: "week" } },
  { name: SEARCH.teamLate, filters: { due: "late" } },
  { name: SEARCH.toReview, filters: { reviewer: "me", status: "review" } },
];

const VIEWS_KEY = ["savedViews"];
async function fetchViews(teamId: string): Promise<SavedView[] | null> {
  const { data, error } = await browserDb().from("saved_views").select("id, name, filters, shared, created_by").eq("team_id", teamId).order("created_at");
  return error ? null : (data as SavedView[]);
}

/** ค้นหาทันทีขณะพิมพ์ (หน่วง 200 ms) + ตัวกรอง + มุมมองที่บันทึก (ส่วนตัว/แชร์ทั้งทีม) */
export function SearchView() {
  const { tasks, members, me, names, colors, progress, projects, teams } = useWork();
  const qc = useQueryClient();
  const today = todayKey();
  const teamId = teams[0]?.id ?? "";
  const people = [...new Map(members.map((m) => [m.user_id, m.name]))].map(([id, name]) => ({ id, name }));
  const labels = [...new Set(tasks.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b, "th"));
  const projectNames = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  const [text, setText] = useState("");
  const [f, setF] = useState<SearchFilters>(EMPTY_FILTERS);
  const [viewName, setViewName] = useState("");
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);
  const views = useQuery({ queryKey: VIEWS_KEY, queryFn: () => fetchViews(teamId), enabled: Boolean(teamId) });

  // พิมพ์แล้วรอ 200 ms ค่อยค้น
  useEffect(() => {
    const timer = setTimeout(() => setF((cur) => (cur.q === text ? cur : { ...cur, q: text })), 200);
    return () => clearTimeout(timer);
  }, [text]);

  const results = useMemo(
    () => searchTasks(tasks, f, { me, today, names, projects: projectNames }).sort(compareWork).slice(0, 100),
    // projectNames สร้างจาก projects ทุกครั้ง จึงใช้ projects แทน
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [f, tasks, names, me, today, projects],
  );

  const apply = (filters: Partial<SearchFilters>) => {
    const next = { ...EMPTY_FILTERS, ...filters };
    setText(next.q);
    setF(next);
  };
  const set = (patch: Partial<SearchFilters>) => setF((cur) => ({ ...cur, ...patch }));

  const save = async () => {
    if (!viewName.trim() || !teamId) return;
    setSaving(true);
    const { q, owner, status, due, project, label, priority } = f;
    const { error } = await browserDb().from("saved_views").insert({ team_id: teamId, name: viewName.trim(), filters: { q, owner, status, due, project, label, priority }, shared });
    setSaving(false);
    if (error) return showToast({ text: SEARCH.saveFailed, tone: "error", action: { label: SEARCH.retry, run: save } });
    setViewName("");
    showToast({ text: shared ? SEARCH.savedShared : SEARCH.saved });
    qc.invalidateQueries({ queryKey: VIEWS_KEY });
  };
  const remove = async (view: SavedView) => {
    if (!window.confirm(SEARCH.confirmDelete(view.name))) return;
    const { error } = await browserDb().from("saved_views").delete().eq("id", view.id);
    if (error) showToast({ text: SEARCH.deleteFailed, tone: "error" });
    qc.invalidateQueries({ queryKey: VIEWS_KEY });
  };

  // ลูกศรลงจากช่องค้นหา = ไปผลลัพธ์แรก (ลูกศรขึ้นลงระหว่างแถวและ Enter จัดการในคีย์ลัดกลาง)
  const toResults = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown") return;
    const first = document.querySelector<HTMLElement>("[data-results] a[data-row]");
    if (first) {
      e.preventDefault();
      first.focus();
    }
  };

  const select = cn(inputClass, "sm:w-auto");
  const chip = "flex min-h-11 items-center rounded-full border border-line bg-surface text-sm font-semibold";
  return (
    <>
      <input
        id="search-input"
        type="search"
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={toResults}
        placeholder={SEARCH.placeholder}
        aria-label={SEARCH.placeholder}
        className={inputClass}
      />

      <div role="group" aria-label={SEARCH.filters} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <select aria-label={FIELD.owner} value={f.owner} onChange={(e) => set({ owner: e.target.value })} className={select}>
          <option value="">{FIELD.everyone}</option>
          <option value="me">{FIELD.mine}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label={TEXT.groupStatus} value={f.status} onChange={(e) => set({ status: e.target.value })} className={select}>
          <option value="">{FIELD.allStatus}</option>
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <option key={s} value={s}>
              {STATUS[s]}
            </option>
          ))}
        </select>
        <select aria-label={FIELD.due} value={f.due} onChange={(e) => set({ due: e.target.value })} className={select}>
          <option value="">{FIELD.allDue}</option>
          <option value="late">{FIELD.dueLate}</option>
          <option value="today">{FIELD.dueToday}</option>
          <option value="week">{FIELD.dueWeek}</option>
        </select>
        <select aria-label={SEARCH.project} value={f.project} onChange={(e) => set({ project: e.target.value })} className={select}>
          <option value="">{SEARCH.allProjects}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label={SEARCH.label} value={f.label} onChange={(e) => set({ label: e.target.value })} className={select}>
          <option value="">{SEARCH.allLabels}</option>
          {labels.length ? null : <option disabled>{SEARCH.noLabels}</option>}
          {labels.map((l) => (
            <option key={l} value={l}>
              @{l}
            </option>
          ))}
        </select>
        <select aria-label={SEARCH.priority} value={f.priority} onChange={(e) => set({ priority: e.target.value })} className={select}>
          <option value="">{SEARCH.allPriorities}</option>
          <option value="1">{PRIORITY[1]}</option>
          <option value="4">{PRIORITY[4]}</option>
        </select>
      </div>

      {labels.length ? null : (
        <p className="text-[13px] text-ink-2">
          {SEARCH.noLabels} · {SEARCH.noLabelsHint}
        </p>
      )}

      <div role="group" aria-label={SEARCH.views} className="flex flex-wrap gap-2">
        {DEFAULT_VIEWS.map((v) => (
          <button key={v.name} type="button" onClick={() => apply(v.filters)} className={cn(chip, "cursor-pointer px-4 hover:border-brand")}>
            {v.name}
          </button>
        ))}
        {(views.data ?? []).map((v) => (
          <span key={v.id} className={chip}>
            <button type="button" onClick={() => apply(v.filters)} className="min-h-11 cursor-pointer pr-2 pl-4">
              {v.name}
              {v.shared ? <span className="ml-1 text-ink-3">· {SEARCH.team}</span> : null}
            </button>
            {v.created_by === me ? (
              <button type="button" aria-label={TEXT.deleteView(v.name)} onClick={() => remove(v)} className="min-h-11 cursor-pointer px-3 text-ink-3 hover:text-danger">
                ×
              </button>
            ) : null}
          </span>
        ))}
      </div>

      {views.data === null ? (
        <p className="text-sm text-ink-2">{SEARCH.notReady}</p>
      ) : (
        <form
          className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input aria-label={SEARCH.viewName} placeholder={SEARCH.viewName} maxLength={60} value={viewName} onChange={(e) => setViewName(e.target.value)} className={cn(inputClass, "sm:flex-1")} />
          <label className="flex min-h-11 items-center gap-2 text-[15px] font-medium">
            <input type="checkbox" className="size-5 accent-brand" checked={shared} onChange={(e) => setShared(e.target.checked)} />
            {SEARCH.shareTeam}
          </label>
          <Button type="submit" className="min-h-11" disabled={!viewName.trim() || saving}>
            {SEARCH.saveView}
          </Button>
        </form>
      )}

      <p className="text-sm text-ink-2" aria-live="polite">
        {results.length ? TEXT.results(results.length) : SEARCH.noResults}
      </p>
      <div className={groupClass} data-results>
        {results.map((t) => (
          <TaskRow key={t.id} task={t} today={today} names={names} colors={colors} progress={progress[t.id]} project={projectNames[t.project_id]} />
        ))}
      </div>
    </>
  );
}

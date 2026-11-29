"use client";

import { useState } from "react";
import { dateKey, formatDayWithYear } from "@/lib/date";
import { UPDATE_HEALTH_LABEL, type BurnupPoint, type UpdateHealth } from "@/lib/plan";
import type { ProjectUpdate } from "@/lib/plan-data";
import { cn } from "@/lib/utils";

const HEALTH_STYLE: Record<UpdateHealth, { dot: string; pill: string }> = {
  on_track: { dot: "bg-done", pill: "bg-done-soft text-done" },
  at_risk: { dot: "bg-amber-500", pill: "bg-pending-soft text-pending" },
  off_track: { dot: "bg-danger", pill: "bg-danger-soft text-danger" },
  none: { dot: "bg-ink-3", pill: "bg-subtle text-ink-2" },
};

/** ป้ายสุขภาพ 4 ระดับ (เขียว/เหลือง/แดง/เทา) — กดเพื่อดูอัปเดตล่าสุดได้โดยไม่ต้องเข้าหน้า */
export function UpdateHealthBadge({
  health,
  latest,
  authorName,
  overdue,
  interactive = true,
  className,
}: {
  health: UpdateHealth;
  latest?: ProjectUpdate | null;
  authorName?: string;
  overdue?: boolean;
  interactive?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const style = HEALTH_STYLE[health];
  const label = overdue && latest ? "เลยรอบอัปเดต" : UPDATE_HEALTH_LABEL[health];

  if (!interactive) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold", style.pill, className)}>
        <span aria-hidden="true" className={cn("size-2 rounded-full", style.dot)} />
        {label}
      </span>
    );
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold transition hover:brightness-95 active:scale-95",
          style.pill,
          className,
        )}
      >
        <span aria-hidden="true" className={cn("size-2 rounded-full", style.dot)} />
        {label}
      </button>

      {open ? (
        <>
          <span
            aria-hidden="true"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            className="fixed inset-0 z-40"
          />
          <div
            role="dialog"
            aria-label="อัปเดตล่าสุด"
            onClick={(e) => e.stopPropagation()}
            className="ui-pop-in absolute top-full left-0 z-50 mt-1.5 w-72 rounded-2xl border border-line bg-surface p-3.5 text-left shadow-xl sm:w-80"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold", style.pill)}>
                <span aria-hidden="true" className={cn("size-2 rounded-full", style.dot)} />
                {label}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer text-xs font-semibold text-ink-3 hover:text-ink"
              >
                ปิด
              </button>
            </div>
            {latest ? (
              <div className="flex flex-col gap-1">
                <p className="text-[11px] text-ink-2">
                  <span className="font-semibold text-ink">{authorName ?? "สมาชิก"}</span> ·{" "}
                  {formatDayWithYear(dateKey(new Date(latest.created_at)))}
                </p>
                <p className="line-clamp-4 whitespace-pre-wrap break-words text-xs text-ink">{latest.body}</p>
                {overdue ? (
                  <p className="mt-1 rounded-lg bg-pending-soft px-2 py-1 text-[11px] font-semibold text-pending">
                    เลยกำหนดรอบอัปเดตแล้ว ควรเขียนอัปเดตใหม่
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-ink-2">ยังไม่มีอัปเดตของรายการนี้ กด &quot;เขียนอัปเดต&quot; เพื่อรายงานสถานะ</p>
            )}
          </div>
        </>
      ) : null}
    </span>
  );
}

/** กราฟขอบเขตกับงานเสร็จตามเวลา (Burnup SVG) + วันคาดว่าจะเสร็จ */
export function ProjectBurnupChart({
  points,
  projectedDate,
  compact = false,
}: {
  points: BurnupPoint[];
  projectedDate: string | null;
  compact?: boolean;
}) {
  if (!points.length) return null;
  const width = 420;
  const height = compact ? 110 : 145;
  const padX = 24;
  const padY = 16;
  const maxY = Math.max(1, ...points.map((p) => Math.max(p.scope, p.done)));

  const xOf = (i: number) => (points.length === 1 ? padX : padX + ((width - padX * 2) * i) / (points.length - 1));
  const yOf = (val: number) => height - padY - ((height - padY * 2) * val) / maxY;

  const scopePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i)} ${yOf(p.scope)}`).join(" ");
  const donePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i)} ${yOf(p.done)}`).join(" ");
  const doneArea = `${donePath} L ${xOf(points.length - 1)} ${height - padY} L ${xOf(0)} ${height - padY} Z`;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-app/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 font-semibold">
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-0.5 w-3 rounded bg-brand/60" />
            ขอบเขต ({points[points.length - 1]?.scope ?? 0})
          </span>
          <span className="inline-flex items-center gap-1.5 text-done">
            <span className="h-2 w-2 rounded-full bg-done" />
            เสร็จแล้ว ({points[points.length - 1]?.done ?? 0})
          </span>
        </div>
        <span className="font-semibold text-ink-2">
          คาดว่าจะเสร็จ:{" "}
          <strong className="text-ink">{projectedDate ? formatDayWithYear(projectedDate) : "ยังไม่พอคำนวณ"}</strong>
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full overflow-visible" role="img" aria-label="กราฟขอบเขตและงานเสร็จตามเวลา">
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="var(--line)" strokeWidth="1" />
        <path d={doneArea} fill="var(--done)" opacity="0.12" />
        <path d={scopePath} fill="none" stroke="var(--brand)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="4 3" />
        <path d={donePath} fill="none" stroke="var(--done)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={p.date}>
            <circle cx={xOf(i)} cy={yOf(p.done)} r="3.5" fill="var(--done)" />
            {(i === 0 || i === points.length - 1) ? (
              <text
                x={xOf(i)}
                y={height - 2}
                textAnchor={i === 0 ? "start" : "end"}
                fontSize="10"
                fill="var(--ink-3)"
              >
                {p.date.slice(5)}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </div>
  );
}

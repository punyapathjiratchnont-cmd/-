"use client";

import { AlertTriangle, CheckCircle2, Search, Sun } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { MemberCard, type CardDetails } from "@/components/member-card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CARD_COLORS, type CardColor } from "@/lib/card-colors";

export type MemberDailyUpdate = {
  yesterday: string;
  today: string;
  blockers: string;
  away: boolean;
};

export type TeamMemberItem = {
  id: string;
  name: string;
  isMe: boolean;
  joinedAt: string;
  photoUrl?: string;
  lifeGoal: string | null;
  /** รายงานอัปเดตประจำวันวันนี้ */
  dailyUpdate: MemberDailyUpdate | null;
  /** จำนวนงานที่ยังไม่ส่ง ที่คนนี้ถืออยู่ */
  openTasks: number;
  card: CardDetails | null;
};

function InitialAvatar({ name, color }: { name: string; color: string }) {
  const ch = (name.trim()[0] || "?").toUpperCase();
  return (
    <span
      style={{ background: color }}
      className="flex size-full items-center justify-center text-xl font-bold text-white"
    >
      {ch}
    </span>
  );
}

export function MembersGrid({
  teamName,
  members,
}: {
  teamName: string | null;
  members: TeamMemberItem[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<TeamMemberItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      [m.name, m.card?.school ?? "", m.card?.email ?? "", m.lifeGoal ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [members, query]);

  return (
    <div className="flex flex-col gap-5">
      {/* แถบสรุปจำนวนสมาชิก + ค้นหา */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {teamName ? (
            <span className="rounded-full bg-surface px-3.5 py-1 text-sm font-semibold text-ink ring-1 ring-line">
              {teamName}
            </span>
          ) : null}
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
            ทั้งหมด {members.length} คน
          </span>
          <Link
            href="/daily"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1 text-xs font-bold text-on-brand transition hover:opacity-90"
          >
            <Sun aria-hidden="true" className="size-3.5" />
            เขียนอัปเดตวันนี้
          </Link>
        </div>

        {members.length > 1 ? (
          <div className="relative w-full sm:w-72">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อ, โรงเรียน, เป้าหมาย…"
              aria-label="ค้นหาสมาชิกในทีม"
              className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-ink-3 focus:border-brand focus-visible:outline-none"
            />
          </div>
        ) : null}
      </div>

      {/* รายชื่อสมาชิก */}
      {members.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-10 text-center">
          <p className="text-base font-semibold text-ink">ยังไม่มีข้อมูลสมาชิกในทีม</p>
          <p className="mt-1 text-sm text-ink-2">
            เมื่อสมาชิกกรอกรหัสเข้าทีมเรียบร้อยแล้ว รายชื่อทุกคนจะแสดงที่นี่
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-10 text-center text-sm text-ink-2">
          ไม่พบสมาชิกที่ตรงกับ &ldquo;{query.trim()}&rdquo;
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m, idx) => {
            const theme = CARD_COLORS[(m.card?.card_color as CardColor) ?? "green"] ?? CARD_COLORS.green;
            return (
              <li key={m.id} style={{ animationDelay: `${idx * 50}ms` }} className="ui-fade-up">
                <button
                  type="button"
                  onClick={() => setSelected(m)}
                  className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-transparent hover:shadow-md"
                  style={{ ["--card-accent" as string]: theme.main }}
                >
                  <div className="flex items-center gap-4 p-5">
                    <div
                      className="size-20 shrink-0 overflow-hidden rounded-full border-[3px] bg-subtle shadow-xs"
                      style={{ borderColor: theme.main }}
                    >
                      {m.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.photoUrl}
                          alt={m.name}
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <InitialAvatar name={m.name} color={theme.main} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[16px] font-bold text-ink">{m.name}</p>
                        {m.isMe ? (
                          <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                            คุณ
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[14px] font-semibold text-ink-2">ถืองานอยู่ {m.openTasks} งาน</p>
                      {m.card?.school ? (
                        <p className="mt-0.5 truncate text-[13px] text-ink-2">{m.card.school}</p>
                      ) : null}
                      {m.card?.email ? (
                        <p className="mt-0.5 truncate text-[12px] text-ink-3">{m.card.email}</p>
                      ) : null}
                    </div>
                  </div>

                  {/* รายงานอัปเดตประจำวันวันนี้ */}
                  <div className="mx-4 mb-3 flex flex-col gap-1.5 rounded-xl border border-line/70 bg-app/75 px-3 py-2.5 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-ink">
                        <Sun aria-hidden="true" className="size-3.5 text-brand" />
                        อัปเดตวันนี้
                      </span>
                      {m.dailyUpdate ? (
                        m.dailyUpdate.away ? (
                          <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-bold text-ink-2">
                            ไม่อยู่ / ลา
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-done-soft px-2 py-0.5 text-[10px] font-bold text-done">
                            <CheckCircle2 aria-hidden="true" className="size-3" />
                            ส่งแล้ว
                          </span>
                        )
                      ) : (
                        <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink-3">
                          ยังไม่อัปเดต
                        </span>
                      )}
                    </div>

                    {m.dailyUpdate && !m.dailyUpdate.away ? (
                      <>
                        {m.dailyUpdate.today ? (
                          <p className="line-clamp-2 whitespace-pre-wrap text-ink">{m.dailyUpdate.today}</p>
                        ) : m.dailyUpdate.yesterday ? (
                          <p className="line-clamp-2 whitespace-pre-wrap text-ink-2">เมื่อวาน: {m.dailyUpdate.yesterday}</p>
                        ) : (
                          <p className="text-ink-2">ส่งรายงานประจำวันแล้ว</p>
                        )}
                        {m.dailyUpdate.blockers ? (
                          <p className="inline-flex items-start gap-1 rounded-lg bg-danger-soft px-2 py-1 text-[11px] font-semibold text-danger">
                            <AlertTriangle aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
                            <span className="line-clamp-1">ติดขัด: {m.dailyUpdate.blockers}</span>
                          </p>
                        ) : null}
                      </>
                    ) : !m.dailyUpdate && m.lifeGoal ? (
                      <p className="line-clamp-2 text-ink-2">{m.lifeGoal}</p>
                    ) : null}
                  </div>

                  <div
                    className="mt-auto h-1.5 w-full transition-opacity group-hover:opacity-90"
                    style={{ background: theme.main }}
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* หน้าต่างดูบัตรสมาชิกของเพื่อนร่วมทีม (เลย์เอาต์แนวนอน 2 คอลัมน์เหมือนหน้าโปรไฟล์) */}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent
          showCloseButton={false}
          className="w-[95vw] gap-0 overflow-hidden rounded-[28px] border-[#E4DEC9] bg-[#F8F6EE] p-0 shadow-2xl sm:max-w-[1040px]"
        >
          {selected ? (
            <div className="profile-scroll max-h-[90dvh] overflow-y-auto p-5 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <DialogHeader className="text-left">
                  <DialogTitle className="flex items-center gap-2 text-[22px] font-bold text-[#282B4A]">
                    <span>{selected.name}</span>
                    {selected.isMe ? (
                      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                        คุณ
                      </span>
                    ) : null}
                  </DialogTitle>
                  <DialogDescription className="text-[13.5px] text-[#625E53]">
                    บัตรสมาชิกและเป้าหมายในชีวิต
                  </DialogDescription>
                </DialogHeader>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="ปิดหน้าต่าง"
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#DFD7C1] bg-white text-[#282B4A] shadow-xs transition-all duration-150 hover:scale-105 hover:border-[#282B4A] hover:bg-[#282B4A] hover:text-white focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 active:scale-95"
                >
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_290px] lg:items-start">
                <div className="min-w-0">
                  {selected.card ? (
                    <MemberCard name={selected.name} card={selected.card} photoUrl={selected.photoUrl} />
                  ) : (
                    <div className="rounded-[24px] border-2 border-[#EBE2C8] bg-[#FCF8ED] p-10 text-center text-sm text-[#625E53]">
                      สมาชิกคนนี้ยังไม่ได้สร้างบัตรข้อมูลส่วนตัว
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-4">
                  {/* รายงานอัปเดตวันนี้แบบเต็ม */}
                  <div className="flex flex-col gap-2.5 rounded-[24px] border-2 border-[#EBE2C8] bg-[#FCF8ED] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14.5px] font-bold text-[#282B4A]">รายงานอัปเดตวันนี้</p>
                      {selected.dailyUpdate ? (
                        <span className="rounded-full bg-done-soft px-2.5 py-0.5 text-[11px] font-bold text-done">
                          {selected.dailyUpdate.away ? "ไม่อยู่ / ลา" : "ส่งแล้ววันนี้"}
                        </span>
                      ) : (
                        <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-ink-3">
                          ยังไม่อัปเดต
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 rounded-2xl border border-[#E4D9BC] bg-white p-3.5 text-[13.5px] leading-relaxed text-[#282B4A]">
                      {selected.dailyUpdate ? (
                        selected.dailyUpdate.away ? (
                          <p className="text-ink-2">วันนี้ไม่อยู่ / ลา</p>
                        ) : (
                          <>
                            {selected.dailyUpdate.yesterday ? (
                              <div>
                                <p className="text-[11px] font-bold text-ink-2">เมื่อวานทำอะไร</p>
                                <p className="whitespace-pre-wrap">{selected.dailyUpdate.yesterday}</p>
                              </div>
                            ) : null}
                            {selected.dailyUpdate.today ? (
                              <div>
                                <p className="text-[11px] font-bold text-ink-2">วันนี้จะทำอะไร</p>
                                <p className="whitespace-pre-wrap">{selected.dailyUpdate.today}</p>
                              </div>
                            ) : null}
                            {selected.dailyUpdate.blockers ? (
                              <div className="rounded-xl bg-danger-soft p-2.5 text-danger">
                                <p className="text-[11px] font-bold">ติดขัด / ต้องการความช่วยเหลือ</p>
                                <p className="whitespace-pre-wrap font-medium">{selected.dailyUpdate.blockers}</p>
                              </div>
                            ) : null}
                          </>
                        )
                      ) : (
                        <p className="text-[#9A907A]">ยังไม่ได้ส่งอัปเดตประจำวันวันนี้</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 rounded-[24px] border-2 border-[#EBE2C8] bg-[#FCF8ED] p-5">
                    <p className="text-[14.5px] font-bold text-[#282B4A]">เป้าหมายในชีวิต</p>
                    <div className="min-h-[100px] rounded-2xl border border-[#E4D9BC] bg-white p-3.5 text-[14px] leading-relaxed text-[#282B4A]">
                      {selected.lifeGoal ? (
                        <p className="whitespace-pre-wrap">{selected.lifeGoal}</p>
                      ) : (
                        <p className="text-[#9A907A]">ยังไม่ได้เขียนเป้าหมายในชีวิต</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

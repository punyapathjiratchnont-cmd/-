"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signOutAction } from "@/app/actions";
import { updateLifeGoal } from "@/app/welcome/actions";
import { IdCardForm } from "@/components/id-card-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CARD_COLORS, type CardColor } from "@/lib/card-colors";
import { showToast } from "@/lib/toast";

function DefaultAvatarIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="#9CA3AF" />
      <circle cx="24" cy="18" r="8" fill="#181B20" />
      <path d="M10 40c2.5-7 8-11 14-11s11.5 4 14 11" fill="#181B20" />
    </svg>
  );
}

export function ProfileLauncher({
  userId,
  email,
  photoUrl,
  defaults,
  initialLifeGoal,
}: {
  userId: string;
  email: string;
  photoUrl?: string;
  defaults: {
    name: string;
    birthDate: string;
    gender: string;
    phone: string;
    school: string;
    photo: string;
    cardColor: string;
  };
  initialLifeGoal: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [avatar, setAvatar] = useState(photoUrl);
  const [cardColor, setCardColor] = useState<CardColor>((defaults.cardColor as CardColor) || "green");
  const [lifeGoal, setLifeGoal] = useState(initialLifeGoal);
  const [goalPending, setGoalPending] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  const ringColor = CARD_COLORS[cardColor]?.main ?? "#282b4a";

  const saveGoal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (goalPending) return;
    setGoalPending(true);
    setGoalError(null);
    const fd = new FormData();
    fd.set("lifeGoal", lifeGoal);
    const res = await updateLifeGoal({}, fd);
    setGoalPending(false);
    if (res.error) {
      setGoalError(res.error);
    } else {
      showToast({ text: "บันทึกเป้าหมายในชีวิตแล้ว" });
      router.refresh();
    }
  };

  return (
    <>
      {/* ไอคอนโปรไฟล์วงกลมมุมขวาบน ดึงรูปจริงจากการ์ดโปรไฟล์ */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="เปิดโปรไฟล์ของฉัน"
        title={defaults.name || email}
        style={{ borderColor: ringColor }}
        className="fixed right-5 top-[max(1.25rem,env(safe-area-inset-top))] z-30 flex size-12 cursor-pointer items-center justify-center overflow-hidden rounded-full border-[2.5px] bg-[#22252A] shadow-md transition-transform duration-200 hover:scale-105 active:scale-95"
      >
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt={defaults.name || "โปรไฟล์"} className="size-full object-cover" />
        ) : (
          <DefaultAvatarIcon />
        )}
      </button>

      {/* หน้าต่างการ์ดโปรไฟล์แนวนอน: ขอบโค้งเรียบ แถบเลื่อนอยู่ข้างใน จอคอมวาง 2 คอลัมน์สมดุล */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          className="w-[95vw] gap-0 overflow-hidden rounded-[28px] border-[#E4DEC9] bg-[#F8F6EE] p-0 shadow-2xl sm:max-w-[1040px]"
        >
          <div className="profile-scroll max-h-[90dvh] overflow-y-auto p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <DialogHeader className="text-left">
                <DialogTitle className="text-[22px] font-bold text-[#282B4A]">โปรไฟล์ของฉัน</DialogTitle>
                <DialogDescription className="text-[13.5px] text-[#625E53]">
                  แตะที่รูปหรือช่องข้อมูลบนการ์ดเพื่อแก้ไข แล้วกดบันทึกได้เลย
                </DialogDescription>
              </DialogHeader>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="ปิดหน้าต่างโปรไฟล์"
                className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#DFD7C1] bg-white text-[#282B4A] shadow-xs transition-all duration-150 hover:scale-105 hover:border-[#282B4A] hover:bg-[#282B4A] hover:text-white active:scale-95"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_290px] lg:items-start">
              {/* ซ้าย: การ์ดสมาชิกแนวนอน */}
              <div className="min-w-0">
                <IdCardForm
                  userId={userId}
                  email={email}
                  next="/my"
                  photoUrl={avatar}
                  defaults={{ ...defaults, cardColor }}
                  submitLabel="บันทึกข้อมูลโปรไฟล์"
                  onComplete={(saved) => {
                    if (saved.photoUrl) setAvatar(saved.photoUrl);
                    setCardColor(saved.cardColor);
                    showToast({ text: "บันทึกการ์ดโปรไฟล์แล้ว" });
                    router.refresh();
                  }}
                />
              </div>

              {/* ขวา: เป้าหมายในชีวิต + ออกจากระบบ */}
              <div className="flex flex-col gap-4">
                <form
                  onSubmit={saveGoal}
                  className="flex flex-col gap-3 rounded-[24px] border-2 border-[#EBE2C8] bg-[#FCF8ED] p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="profile-life-goal" className="text-[14.5px] font-bold text-[#282B4A]">
                      เป้าหมายในชีวิตของฉัน
                    </label>
                    <span className="text-[12px] text-[#7D7869]">{lifeGoal.trim().length} / 500</span>
                  </div>
                  <textarea
                    id="profile-life-goal"
                    rows={6}
                    maxLength={500}
                    value={lifeGoal}
                    onChange={(e) => setLifeGoal(e.target.value)}
                    placeholder="เขียนเป้าหมายในชีวิตของคุณ…"
                    className="w-full resize-none rounded-2xl border border-[#E4D9BC] bg-white p-3.5 text-[14px] leading-relaxed text-[#282B4A] outline-none transition focus:border-[#D97A22] focus-visible:outline-none"
                  />
                  {goalError ? (
                    <p role="alert" className="text-[13px] font-semibold text-[#C62828]">
                      {goalError}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    disabled={goalPending || lifeGoal.trim().length < 2}
                    className="w-full cursor-pointer rounded-xl bg-[#F7C948] px-4 py-2.5 text-[14px] font-bold text-[#282B4A] transition hover:bg-[#EBB933] disabled:opacity-45"
                  >
                    {goalPending ? "กำลังบันทึก…" : "บันทึกเป้าหมาย"}
                  </button>
                </form>

                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="w-full cursor-pointer rounded-2xl border border-[#E6D4D2] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#C62828] transition hover:bg-[#FDECEC]"
                  >
                    ออกจากระบบ
                  </button>
                </form>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

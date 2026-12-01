"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { completeOnboarding, verifyTeamCode } from "@/app/welcome/actions";
import { IdCardForm } from "@/components/id-card-form";

type OnboardingStep = "profile" | "team-code" | "life-goal";

const CODE_LENGTH = 7;

function StepDuck({ mode }: { mode: "lock" | "goal" }) {
  return (
    <svg
      viewBox="0 0 240 130"
      className="duck-bob pointer-events-none mx-auto block w-[176px] select-none"
      aria-hidden="true"
    >
      {mode === "goal" ? (
        <>
          <path d="M26 32 L30 40 L38 44 L30 48 L26 56 L22 48 L14 44 L22 40 Z" fill="#F6C344" className="duck-sparkle" />
          <circle cx="212" cy="36" r="5" fill="#F6C344" className="duck-sparkle-delay" />
        </>
      ) : (
        <circle cx="120" cy="74" r="56" fill="#F6C344" opacity="0.18" className="duck-halo" />
      )}
      <g className="duck-tuft">
        <path
          d="M108 26 C102 12, 118 6, 124 16 C130 6, 146 14, 136 28 Z"
          fill="#FFFBF2"
          stroke="#EFE5CE"
          strokeWidth="2.5"
        />
      </g>
      <ellipse cx="120" cy="78" rx="76" ry="44" fill="#FFFBF2" stroke="#EFE5CE" strokeWidth="2.5" />
      <ellipse cx="68" cy="87" rx="11" ry="6.5" fill="#FFAB91" opacity="0.5" />
      <ellipse cx="172" cy="87" rx="11" ry="6.5" fill="#FFAB91" opacity="0.5" />
      <g className="duck-blink">
        <ellipse cx="86" cy="68" rx="10" ry="14" fill="#0D0F17" />
        <circle cx="83" cy="63" r="3" fill="#FFFFFF" />
      </g>
      <g className="duck-blink">
        <ellipse cx="154" cy="68" rx="10" ry="14" fill="#0D0F17" />
        <circle cx="151" cy="63" r="3" fill="#FFFFFF" />
      </g>
      <ellipse cx="120" cy="100" rx="34" ry="11.5" fill="#DFDFE6" />
      <ellipse cx="120" cy="94" rx="41" ry="14" fill="#D97A22" />
      <ellipse cx="120" cy="94" rx="34" ry="9.5" fill="#F6BE45" />
    </svg>
  );
}

/** แถบบอกความคืบหน้า 3 ขั้นตอน: ข้อมูลส่วนตัว → รหัสเข้าทีม → เป้าหมายในชีวิต */
function StepIndicator({ step }: { step: OnboardingStep }) {
  const items: { id: OnboardingStep; num: number; label: string }[] = [
    { id: "profile", num: 1, label: "ข้อมูลส่วนตัว" },
    { id: "team-code", num: 2, label: "รหัสเข้าทีม" },
    { id: "life-goal", num: 3, label: "เป้าหมายในชีวิต" },
  ];
  const currentIdx = items.findIndex((i) => i.id === step);

  return (
    <ol className="mx-auto mb-2 flex w-full max-w-lg flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] font-semibold">
      {items.map((item, idx) => {
        const done = idx < currentIdx;
        const active = idx === currentIdx;
        return (
          <li key={item.id} className="flex items-center gap-2">
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold transition-colors ${
                done
                  ? "bg-[#1C7C4A] text-white"
                  : active
                    ? "bg-[#282B4A] text-[#F7C948]"
                    : "bg-[#E8E4D6] text-[#7D7869]"
              }`}
            >
              {done ? "✓" : item.num}
            </span>
            <span className={active ? "text-[#282B4A]" : "text-[#7D7869]"}>{item.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function WelcomeFlow({
  userId,
  email,
  next,
  photoUrl,
  defaults,
  hasCard,
  isOnboarded = false,
  initialLifeGoal,
}: {
  userId: string;
  email: string;
  next: string;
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
  hasCard: boolean;
  isOnboarded?: boolean;
  initialLifeGoal: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<OnboardingStep>(isOnboarded ? "profile" : hasCard ? "team-code" : "profile");
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(""));
  const [verifiedCode, setVerifiedCode] = useState("");
  const [lifeGoal, setLifeGoal] = useState(initialLifeGoal);
  const [shakeKey, setShakeKey] = useState(0);
  const [codePending, setCodePending] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [goalPending, setGoalPending] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const fullCode = digits.join("");

  const submitCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (fullCode.length < CODE_LENGTH || codePending) return;
    setCodePending(true);
    setCodeError(null);
    const fd = new FormData();
    fd.set("teamCode", fullCode);
    const res = await verifyTeamCode({}, fd);
    setCodePending(false);
    if (res.message === "ok") {
      setVerifiedCode(fullCode);
      setStep("life-goal");
    } else {
      setCodeError(res.error ?? "รหัสเข้าทีมไม่ถูกต้อง");
      setShakeKey((k) => k + 1);
    }
  };

  const submitGoal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (lifeGoal.trim().length < 2 || goalPending) return;
    setGoalPending(true);
    setGoalError(null);
    const fd = new FormData();
    fd.set("teamCode", verifiedCode || fullCode);
    fd.set("lifeGoal", lifeGoal);
    const res = await completeOnboarding({}, fd);
    if (res.message === "ok") {
      router.push(next);
      router.refresh();
    } else {
      setGoalError(res.error ?? "บันทึกไม่สำเร็จ กรุณาลองใหม่");
      setGoalPending(false);
    }
  };

  const setDigitAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => {
        const copy = [...prev];
        copy[index] = "";
        return copy;
      });
      return;
    }
    // รองรับการพิมพ์หรือวางหลายตัวเลขพร้อมกัน
    setDigits((prev) => {
      const copy = [...prev];
      for (let i = 0; i < clean.length && index + i < CODE_LENGTH; i++) {
        copy[index + i] = clean[i];
      }
      return copy;
    });
    const nextIdx = Math.min(index + clean.length, CODE_LENGTH - 1);
    inputRefs.current[nextIdx]?.focus();
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const nextDigits = Array(CODE_LENGTH).fill("");
    for (let i = 0; i < pasted.length; i++) nextDigits[i] = pasted[i];
    setDigits(nextDigits);
    inputRefs.current[Math.min(pasted.length, CODE_LENGTH - 1)]?.focus();
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {!isOnboarded ? <StepIndicator step={step} /> : null}

      {step === "profile" ? (
        <div key="step-profile" className="duck-card-enter flex flex-col gap-3">
          <h1 className="card-title-in text-center text-[26px] font-bold leading-10">
            {isOnboarded ? "แก้ไขบัตรสมาชิกของคุณ" : "ทำบัตรสมาชิกของคุณ"}
          </h1>
          <IdCardForm
            userId={userId}
            email={email}
            next={next}
            photoUrl={photoUrl}
            defaults={defaults}
            onComplete={() => {
              if (isOnboarded) {
                router.push(next);
                router.refresh();
              } else {
                setStep("team-code");
              }
            }}
          />
        </div>
      ) : step === "team-code" ? (
        <section
          key="step-code"
          aria-label="กรอกรหัสเข้าทีม"
          className="duck-card-enter mx-auto flex w-full max-w-lg flex-col items-center rounded-[32px] border-2 border-[#EDE3CB] bg-[#FCF8ED] px-6 py-8 text-center shadow-[0_24px_60px_-20px_rgba(18,23,46,0.18)] sm:px-10 sm:py-10"
        >
          <div className="mb-2 flex w-full items-center justify-between">
            <button
              type="button"
              onClick={() => setStep("profile")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#5E5A4F] ring-1 ring-[#E6DEC8] transition hover:bg-[#FFF5D9]"
            >
              ← แก้ข้อมูลบัตร
            </button>
            <span className="text-[12px] font-bold text-[#B96A12]">ขั้นตอนที่ 2 / 3</span>
          </div>

          <StepDuck mode="lock" />

          <h1 className="mt-3 text-[28px] font-bold tracking-tight text-[#282B4A]">
            กรอกรหัสเข้าทีม
          </h1>
          <p className="mt-1.5 max-w-sm text-[14.5px] leading-relaxed text-[#625E53]">
            ระบบนี้ใช้งานเฉพาะสมาชิกในทีมเดียวกัน กรุณากรอกรหัสเข้าทีม 7 หลักเพื่อไปต่อ
          </p>

          <form onSubmit={submitCode} className="mt-7 flex w-full flex-col items-center gap-5">
            <input type="hidden" name="teamCode" value={fullCode} />

            {/* ช่องกรอกรหัส 7 หลัก */}
            <div
              key={shakeKey}
              className={`grid w-full max-w-[368px] grid-cols-7 gap-1.5 sm:gap-2.5 ${
                shakeKey > 0 ? "duck-shake" : ""
              }`}
            >
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    inputRefs.current[i] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={1}
                  autoFocus={i === 0}
                  value={d}
                  aria-label={`รหัสหลักที่ ${i + 1}`}
                  onChange={(e) => setDigitAt(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  onPaste={handlePaste}
                  className="h-13 w-full min-w-0 rounded-2xl border-2 border-[#E4D9BC] bg-white text-center text-xl font-bold text-[#282B4A] outline-none transition-all focus:scale-105 focus:border-[#D97A22] focus:ring-4 focus:ring-[#F7C948]/30 sm:h-16 sm:text-[26px]"
                />
              ))}
            </div>

            {codeError ? (
              <p
                role="alert"
                className="w-full rounded-xl bg-[#FDECEC] px-4 py-2.5 text-[13.5px] font-semibold text-[#C62828]"
              >
                {codeError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={codePending || fullCode.length < CODE_LENGTH}
              className="duck-btn-shine flex h-[56px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#282B4A] text-[16px] font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#363A5E] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {codePending ? "กำลังตรวจสอบรหัส…" : "ยืนยันรหัสเข้าทีม →"}
            </button>
          </form>
        </section>
      ) : (
        <section
          key="step-goal"
          aria-label="เป้าหมายในชีวิตของคุณ"
          className="duck-card-enter mx-auto flex w-full max-w-lg flex-col items-center rounded-[32px] border-2 border-[#EFE0B0] bg-[#FFFDF7] px-6 py-8 text-center shadow-[0_24px_60px_-20px_rgba(18,23,46,0.18)] sm:px-10 sm:py-10"
        >
          <div className="mb-2 flex w-full items-center justify-between">
            <button
              type="button"
              onClick={() => setStep("team-code")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FCF8ED] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#5E5A4F] ring-1 ring-[#E6DEC8] transition hover:bg-[#FFF5D9]"
            >
              ← กลับ
            </button>
            <span className="text-[12px] font-bold text-[#1C7C4A]">ขั้นตอนสุดท้าย 3 / 3</span>
          </div>

          <StepDuck mode="goal" />

          <h1 className="mt-3 text-[28px] font-bold tracking-tight text-[#282B4A]">
            เป้าหมายในชีวิตของคุณ
          </h1>
          <p className="mt-1.5 max-w-md text-[14.5px] leading-relaxed text-[#625E53]">
            เขียนสิ่งที่คุณอยากทำให้สำเร็จในชีวิต เพื่อเตือนใจตัวเองในทุกๆ วันก่อนเริ่มลุยงานกับทีม
          </p>

          <form onSubmit={submitGoal} className="mt-6 flex w-full flex-col gap-4 text-left">
            <input type="hidden" name="teamCode" value={verifiedCode || fullCode} />

            <div className="flex flex-col gap-1.5">
              <textarea
                name="lifeGoal"
                required
                rows={5}
                maxLength={500}
                autoFocus
                value={lifeGoal}
                onChange={(e) => setLifeGoal(e.target.value)}
                placeholder="เช่น อยากสร้างผลงานที่ภูมิใจ เก็บเงินพาครอบครัวไปเที่ยว และพัฒนาตัวเองให้เก่งขึ้นทุกวัน…"
                aria-label="เป้าหมายในชีวิตของคุณ"
                className="w-full resize-none rounded-2xl border-2 border-[#E9DFC4] bg-[#FCF8ED] p-4 text-[15.5px] leading-relaxed text-[#282B4A] placeholder:text-[#9A907A] outline-none transition focus:border-[#F6BE45] focus:bg-white focus:ring-4 focus:ring-[#F7C948]/25 focus-visible:outline-none"
              />
              <span className="text-right text-[12px] text-[#8E8778]">
                {lifeGoal.trim().length} / 500 ตัวอักษร
              </span>
            </div>

            {goalError ? (
              <p
                role="alert"
                className="rounded-xl bg-[#FDECEC] px-4 py-2.5 text-center text-[13.5px] font-semibold text-[#C62828]"
              >
                {goalError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={goalPending || lifeGoal.trim().length < 2}
              className="duck-btn-shine flex h-[56px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#F7C948] text-[16.5px] font-bold text-[#282B4A] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EBB933] hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {goalPending ? "กำลังบันทึกและพาเข้าสู่ทีม…" : "บันทึกเป้าหมายและเข้าสู่ทีม →"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

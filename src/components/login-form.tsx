"use client";

import { useActionState, useEffect, useRef, useState, type CSSProperties } from "react";
import { signInWithEmail, signInWithGoogle, type FormState } from "@/app/actions";

type Step = "choice" | "signup" | "login";

const QUACKS = ["ก้าบ! 💛", "ก้าบๆ! ✨", "สู้ๆ นะ!", "ลุยกันเลย! 🚀", "Quack! 🐥"];

const BURST_PARTICLES: { emoji: string; dx: string; dy: string; rot: string }[] = [
  { emoji: "💛", dx: "-54px", dy: "-52px", rot: "-24deg" },
  { emoji: "✨", dx: "56px", dy: "-48px", rot: "28deg" },
  { emoji: "⭐", dx: "-34px", dy: "-72px", rot: "-15deg" },
  { emoji: "✨", dx: "32px", dy: "-74px", rot: "20deg" },
  { emoji: "♪", dx: "0px", dy: "-82px", rot: "12deg" },
];

function useDuckQuack() {
  const [quackCount, setQuackCount] = useState(0);
  const [quacking, setQuacking] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const triggerQuack = () => {
    clearTimeout(timerRef.current);
    setQuackCount((c) => c + 1);
    setQuacking(true);
    timerRef.current = setTimeout(() => setQuacking(false), 1050);
  };

  return {
    quackCount,
    quacking,
    quackText: QUACKS[quackCount % QUACKS.length],
    triggerQuack,
  };
}

/** เอฟเฟกต์ฟองคำพูด "ก้าบ!" + พาร์ติเคิลหัวใจ/ดาวเด้งออกเมื่อจิ้มตัวเป็ด */
function QuackBurst({
  quackCount,
  quacking,
  quackText,
  dark = false,
}: {
  quackCount: number;
  quacking: boolean;
  quackText: string;
  dark?: boolean;
}) {
  if (!quacking || quackCount === 0) return null;
  return (
    <div
      key={quackCount}
      className="pointer-events-none absolute left-1/2 top-4 z-20 select-none"
      aria-hidden="true"
    >
      <span
        className={`duck-quack-bubble inline-block whitespace-nowrap rounded-full px-4 py-1.5 text-[14px] font-bold shadow-md ${
          dark ? "bg-[#F7C948] text-[#141A33]" : "bg-[#282B4A] text-[#FFFBF2]"
        }`}
      >
        {quackText}
      </span>
      {BURST_PARTICLES.map((p, i) => (
        <span
          key={i}
          style={
            {
              "--dx": p.dx,
              "--dy": p.dy,
              "--rot": p.rot,
            } as CSSProperties
          }
          className="duck-particle absolute left-0 top-0 text-[18px]"
        >
          {p.emoji}
        </span>
      ))}
    </div>
  );
}

/** เจ้าเป็ดโผล่จากขอบล่าง — ขยับตามปุ่มที่ชี้ กะพริบตา และจิ้มให้ร้องก้าบได้ */
function PeekingDuck({
  hoverBtn,
  className = "",
}: {
  hoverBtn: "signup" | "login" | null;
  className?: string;
}) {
  const { quackCount, quacking, quackText, triggerQuack } = useDuckQuack();
  const eyeShiftX = hoverBtn === "signup" ? -3 : hoverBtn === "login" ? 3 : 0;
  const eyeShiftY = hoverBtn ? -3 : 0;

  return (
    <button
      type="button"
      onClick={triggerQuack}
      aria-label="จิ้มเจ้าเป็ด"
      className={`duck-peek-in group relative block w-full cursor-pointer border-0 bg-transparent p-0 outline-none transition-transform duration-300 ${
        hoverBtn ? "-translate-y-2.5 scale-[1.03]" : "hover:-translate-y-1.5"
      } ${className}`}
    >
      <QuackBurst quackCount={quackCount} quacking={quacking} quackText={quackText} />
      <svg
        key={quacking ? `q-${quackCount}` : "idle"}
        viewBox="0 0 360 165"
        className={`pointer-events-none block w-full select-none ${quacking ? "duck-squish" : "duck-bob"}`}
        aria-hidden="true"
      >
        <g className="duck-tuft">
          <path
            d="M164 38 C160 16, 178 12, 182 28 C188 14, 206 20, 196 38 Z"
            fill="#FFFBF2"
            stroke="#EFE5CE"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </g>
        <path
          d="M-20 175 C20 58, 100 32, 180 32 C260 32, 340 58, 380 175 Z"
          fill="#FFFBF2"
          stroke="#EFE5CE"
          strokeWidth="3"
        />
        <ellipse
          cx="95"
          cy="116"
          rx="15"
          ry="8"
          fill="#FFAB91"
          className="transition-opacity duration-300"
          opacity={hoverBtn || quacking ? 0.6 : 0.28}
        />
        <ellipse
          cx="265"
          cy="116"
          rx="15"
          ry="8"
          fill="#FFAB91"
          className="transition-opacity duration-300"
          opacity={hoverBtn || quacking ? 0.6 : 0.28}
        />
        <g
          style={{ transform: `translate(${eyeShiftX}px, ${eyeShiftY}px)` }}
          className="transition-transform duration-300"
        >
          <g className="duck-blink">
            <ellipse cx="122" cy="92" rx="14" ry="19" fill="#0D0F17" />
            <circle cx="117" cy="85" r="3.5" fill="#FFFFFF" opacity="0.9" />
          </g>
          <g className="duck-blink">
            <ellipse cx="238" cy="94" rx="14" ry="19" fill="#0D0F17" />
            <circle cx="233" cy="87" r="3.5" fill="#FFFFFF" opacity="0.9" />
          </g>
        </g>
        <ellipse cx="180" cy="136" rx="50" ry="17" fill="#E0E1E6" />
        <g className={quacking ? "duck-beak-quack" : ""}>
          <ellipse cx="180" cy="128" rx="58" ry="20" fill="#D97A22" />
          <ellipse cx="180" cy="128" rx="49" ry="13.5" fill="#F6BE45" />
        </g>
      </svg>
    </button>
  );
}

/** หน้าเจ้าเป็ดสดใสมีแก้มแดง + ประกายวิ้ง (สำหรับ Sign Up โทนเหลืองทอง) */
function SignUpDuckHeader({
  lookingDown,
  sizeClass = "w-[260px]",
}: {
  lookingDown: boolean;
  sizeClass?: string;
}) {
  const { quackCount, quacking, quackText, triggerQuack } = useDuckQuack();

  return (
    <button
      type="button"
      onClick={triggerQuack}
      aria-label="จิ้มเจ้าเป็ด"
      className="relative mx-auto block cursor-pointer border-0 bg-transparent p-0 outline-none"
    >
      <QuackBurst quackCount={quackCount} quacking={quacking} quackText={quackText} />
      <svg
        key={quacking ? `su-${quackCount}` : "su-idle"}
        viewBox="0 0 280 154"
        className={`pointer-events-none mx-auto block select-none ${sizeClass} ${
          quacking ? "duck-squish" : "duck-bob"
        }`}
        aria-hidden="true"
      >
        <path
          d="M40 42 L44 50 L52 54 L44 58 L40 66 L36 58 L28 54 L36 50 Z"
          fill="#FFFBF2"
          className="duck-sparkle"
        />
        <circle cx="242" cy="48" r="5" fill="#FFFBF2" className="duck-sparkle-delay" />
        <circle cx="254" cy="70" r="3" fill="#FFFBF2" className="duck-sparkle" />
        <g className="duck-tuft">
          <path
            d="M126 30 C118 14, 136 6, 144 18 C152 6, 170 16, 158 32 C152 38, 132 38, 126 30 Z"
            fill="#FFFBF2"
          />
        </g>
        <ellipse cx="140" cy="96" rx="92" ry="52" fill="#FFFBF2" />
        <ellipse
          cx="78"
          cy="106"
          rx="13"
          ry="7.5"
          fill="#FFAB91"
          className="transition-opacity duration-300"
          opacity={lookingDown || quacking ? 0.8 : 0.5}
        />
        <ellipse
          cx="202"
          cy="106"
          rx="13"
          ry="7.5"
          fill="#FFAB91"
          className="transition-opacity duration-300"
          opacity={lookingDown || quacking ? 0.8 : 0.5}
        />
        <g
          style={{ transform: `translateY(${lookingDown ? 4 : 0}px)` }}
          className="transition-transform duration-300"
        >
          <g className="duck-blink">
            <ellipse cx="98" cy="84" rx="12" ry="16.5" fill="#0D0F17" />
            <circle cx="94" cy="78" r="3.5" fill="#FFFFFF" />
          </g>
          <g className="duck-blink">
            <ellipse cx="182" cy="86" rx="12" ry="16.5" fill="#0D0F17" />
            <circle cx="178" cy="80" r="3.5" fill="#FFFFFF" />
          </g>
        </g>
        <ellipse cx="140" cy="123" rx="40" ry="13.5" fill="#DFDFE6" />
        <g className={quacking ? "duck-beak-quack" : ""}>
          <ellipse cx="140" cy="116" rx="48" ry="16.5" fill="#D97A22" />
          <ellipse cx="140" cy="116" rx="40" ry="11" fill="#F6BE45" />
        </g>
      </svg>
    </button>
  );
}

/** หน้าเจ้าเป็ดกลางคืนสุดคูล (สำหรับ Log In โทนกรมท่าเข้ม) */
function LogInDuckHeader({
  lookingDown,
  sizeClass = "w-[260px]",
}: {
  lookingDown: boolean;
  sizeClass?: string;
}) {
  const { quackCount, quacking, quackText, triggerQuack } = useDuckQuack();

  return (
    <button
      type="button"
      onClick={triggerQuack}
      aria-label="จิ้มเจ้าเป็ด"
      className="relative mx-auto block cursor-pointer border-0 bg-transparent p-0 outline-none"
    >
      <QuackBurst quackCount={quackCount} quacking={quacking} quackText={quackText} dark />
      <svg
        key={quacking ? `li-${quackCount}` : "li-idle"}
        viewBox="0 0 280 156"
        className={`pointer-events-none mx-auto block select-none ${sizeClass} ${
          quacking ? "duck-squish" : "duck-bob"
        }`}
        aria-hidden="true"
      >
        <circle cx="140" cy="92" r="64" fill="#F7C948" className="duck-halo" />
        <circle cx="44" cy="46" r="3.5" fill="#F7C948" className="duck-sparkle" />
        <circle cx="238" cy="40" r="4" fill="#8BA4F9" className="duck-sparkle-delay" />
        <path
          d="M234 94 L237 100 L243 103 L237 106 L234 112 L231 106 L225 103 L231 100 Z"
          fill="#F7C948"
          className="duck-sparkle"
        />
        <g className="duck-tuft">
          <path
            d="M126 32 C118 16, 136 8, 144 20 C152 8, 170 18, 158 34 Z"
            fill="#FFFBF2"
          />
        </g>
        <ellipse cx="140" cy="96" rx="86" ry="50" fill="#FFFBF2" />
        <g
          style={{ transform: `translateY(${lookingDown ? 4 : 0}px)` }}
          className="transition-transform duration-300"
        >
          <g className="duck-blink">
            <ellipse cx="102" cy="85" rx="11.5" ry="16" fill="#0D0F17" />
            <circle cx="98" cy="79" r="3" fill="#FFFFFF" opacity="0.85" />
          </g>
          <g className="duck-blink">
            <ellipse cx="178" cy="85" rx="11.5" ry="16" fill="#0D0F17" />
            <circle cx="174" cy="79" r="3" fill="#FFFFFF" opacity="0.85" />
          </g>
        </g>
        <ellipse cx="140" cy="122" rx="38" ry="13" fill="#DFDFE6" />
        <g className={quacking ? "duck-beak-quack" : ""}>
          <ellipse cx="140" cy="115" rx="46" ry="16" fill="#D97A22" />
          <ellipse cx="140" cy="115" rx="38" ry="10.5" fill="#F6BE45" />
        </g>
      </svg>
    </button>
  );
}

function GoogleIcon({ colorful = false }: { colorful?: boolean }) {
  if (colorful) {
    return (
      <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.1 5.5c4.2-3.9 6.6-9.6 6.6-16.9z" />
        <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.7l7.9-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.6 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.1 3.2 3 7.3 3 12.5s4.1 9.3 9.17 9.3c5.29 0 8.8-3.72 8.8-8.96 0-.6-.06-1.06-.16-1.74z"
      />
    </svg>
  );
}

export function LoginForm({
  callbackUrl,
  initialError,
}: {
  callbackUrl: string;
  initialError?: string;
}) {
  const [step, setStep] = useState<Step>(initialError ? "login" : "choice");
  const [hoverBtn, setHoverBtn] = useState<"signup" | "login" | null>(null);
  const [lookingDown, setLookingDown] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(signInWithEmail, {});
  const displayError = state.error ?? initialError;

  // =========================================================================
  // 1) MOBILE VIEW (< md): เต็มจอโทรศัพท์ 100% ตัวอักษรและปุ่มใหญ่เด่นชัด
  // =========================================================================
  const mobileView = (
    <div className="flex min-h-dvh w-full flex-col md:hidden">
      {step === "choice" ? (
        <section
          key="m-choice"
          aria-label="เลือกวิธีเข้าใช้งาน"
          className="duck-card-enter relative flex min-h-dvh w-full flex-col justify-between overflow-hidden bg-[#FCF8ED]"
        >
          <div className="relative h-[160px] w-full shrink-0" aria-hidden="true">
            <div className="duck-blob-1 absolute -left-10 -top-12 size-[205px] rounded-full bg-[#F6C344]" />
            <div className="duck-blob-2 absolute left-[46%] top-[32px] size-[76px] rounded-full bg-[#282B4A]" />
            <div className="duck-blob-3 absolute -right-10 top-[24px] size-[140px] rounded-full bg-[#8BA4F9]" />
          </div>

          <div className="relative z-10 flex flex-1 flex-col justify-center px-7 py-2">
            <h1 className="duck-stagger-1 text-[44px] font-bold leading-[1.12] tracking-tight text-[#282B4A]">
              มาเคลียร์งาน
              <br />
              กันเถอะ!
            </h1>
            <p className="duck-stagger-2 mt-4 text-[17px] leading-relaxed text-[#625E53]">
              บอกลาการผัดวันประกันพรุ่ง
              <br />
              จัดการงานทีมให้สนุกและลื่นไหลไปกับเจ้าเป็ด
            </p>

            <div className="duck-stagger-3 mt-9 flex flex-col gap-4">
              <button
                type="button"
                onClick={() => {
                  setHoverBtn(null);
                  setStep("signup");
                }}
                onMouseEnter={() => setHoverBtn("signup")}
                onMouseLeave={() => setHoverBtn(null)}
                className="duck-btn-shine flex h-[62px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#282B4A] text-[18px] font-bold text-white shadow-md transition-all duration-200 active:scale-[0.97]"
              >
                สมัครสมาชิก (Sign Up)
              </button>
              <button
                type="button"
                onClick={() => {
                  setHoverBtn(null);
                  setStep("login");
                }}
                onMouseEnter={() => setHoverBtn("login")}
                onMouseLeave={() => setHoverBtn(null)}
                className="flex h-[62px] w-full cursor-pointer items-center justify-center rounded-2xl border-2 border-[#E5AE32] bg-white/90 text-[18px] font-bold text-[#B96A12] transition-all duration-200 active:scale-[0.97]"
              >
                เข้าสู่ระบบ (Log In)
              </button>
            </div>
          </div>

          <div className="mt-auto shrink-0">
            <PeekingDuck hoverBtn={hoverBtn} />
          </div>
        </section>
      ) : step === "signup" ? (
        <section
          key="m-signup"
          aria-label="สมัครสมาชิก"
          className="duck-card-enter relative flex min-h-dvh w-full flex-col overflow-hidden bg-[#F7C948] px-7 pb-10 pt-7 text-[#282B4A]"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep("choice")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#E5B32E]/80 px-4 py-1.5 text-[14px] font-semibold text-[#473306]"
            >
              ← กลับ
            </button>
            <span className="rounded-full bg-[#FFFBF2]/85 px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[#B96A12]">
              Sign Up
            </span>
          </div>

          <div className="my-auto flex flex-col">
            <SignUpDuckHeader lookingDown={lookingDown} sizeClass="w-[270px]" />

            <h1 className="duck-stagger-1 mt-4 text-center text-[32px] font-bold tracking-tight text-[#282B4A]">
              พร้อมโฟกัสหรือยัง?
            </h1>
            <p className="duck-stagger-1 mt-1.5 text-center text-[15px] text-[#5C4107]">
              สร้างบัญชีใหม่เพื่อเริ่มจัดการงานกับทีม
            </p>

            {displayError ? (
              <p role="alert" className="mt-4 rounded-xl bg-white/85 px-4 py-2.5 text-center text-[14px] font-semibold text-[#C62828]">
                {displayError}
              </p>
            ) : null}

            {state.message ? (
              <p role="status" className="mt-4 rounded-xl bg-white/90 px-4 py-3 text-center text-[14px] font-semibold text-[#1B5E20]">
                {state.message}
              </p>
            ) : null}

            <form action={action} className="duck-stagger-2 mt-6 flex flex-col gap-3.5">
              <input type="hidden" name="callbackUrl" value={callbackUrl} />
              <input
                type="text"
                name="name"
                placeholder="ชื่อของคุณ"
                autoComplete="name"
                aria-label="ชื่อของคุณ"
                onFocus={() => setLookingDown(true)}
                onBlur={() => setLookingDown(false)}
                className="h-[54px] w-full rounded-2xl bg-[#E4B22D]/75 px-4 text-[16px] font-medium text-[#282B4A] placeholder:text-[#6B4E0B]/80 outline-none ring-2 ring-transparent transition focus:bg-[#FFFBF2] focus:ring-[#D97A22]"
              />
              <input
                type="email"
                name="email"
                required
                placeholder="อีเมลของคุณ"
                autoComplete="email"
                aria-label="อีเมลของคุณ"
                onFocus={() => setLookingDown(true)}
                onBlur={() => setLookingDown(false)}
                className="h-[54px] w-full rounded-2xl bg-[#E4B22D]/75 px-4 text-[16px] font-medium text-[#282B4A] placeholder:text-[#6B4E0B]/80 outline-none ring-2 ring-transparent transition focus:bg-[#FFFBF2] focus:ring-[#D97A22]"
              />
              <button
                type="submit"
                disabled={pending}
                className="duck-btn-shine mt-1 flex h-[58px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#C96B14] text-[17px] font-bold text-white shadow-sm transition active:scale-[0.97] disabled:opacity-60"
              >
                {pending ? "กำลังส่งลิงก์…" : "เริ่มลุยเลย! (ส่งลิงก์สมัคร)"}
              </button>
            </form>

            <form action={signInWithGoogle} className="duck-stagger-3 mt-3.5 flex flex-col">
              <input type="hidden" name="callbackUrl" value={callbackUrl} />
              <button
                type="submit"
                className="duck-btn-shine flex h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#EE5A4F] text-[16px] font-semibold text-white shadow-sm transition active:scale-[0.97]"
              >
                <GoogleIcon />
                สมัครด้วย Google
              </button>
            </form>

            <p className="duck-stagger-3 mt-6 text-center text-[15px] text-[#5C4107]">
              มีบัญชีอยู่แล้ว?{" "}
              <button
                type="button"
                onClick={() => setStep("login")}
                className="cursor-pointer font-bold text-[#282B4A] underline underline-offset-2"
              >
                เข้าสู่ระบบ
              </button>
            </p>
          </div>
        </section>
      ) : (
        <section
          key="m-login"
          aria-label="เข้าสู่ระบบ"
          className="duck-card-enter relative flex min-h-dvh w-full flex-col overflow-hidden bg-[#141A33] px-7 pb-10 pt-7 text-[#FFFBF2]"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep("choice")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-4 py-1.5 text-[14px] font-semibold text-[#D6DDF5]"
            >
              ← กลับ
            </button>
            <span className="rounded-full bg-[#F7C948]/20 px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[#F7C948]">
              Log In
            </span>
          </div>

          <div className="my-auto flex flex-col">
            <LogInDuckHeader lookingDown={lookingDown} sizeClass="w-[270px]" />

            <h1 className="duck-stagger-1 mt-4 text-center text-[32px] font-bold tracking-tight text-[#FFFBF2]">
              ยินดีต้อนรับกลับมา!
            </h1>
            <p className="duck-stagger-1 mt-1.5 text-center text-[15px] text-[#A9B4D8]">
              เข้าสู่ระบบด้วยอีเมลหรือบัญชี Google ของคุณ
            </p>

            {displayError ? (
              <p role="alert" className="mt-4 rounded-xl bg-[#EF5350]/20 px-4 py-2.5 text-center text-[14px] font-semibold text-[#FFCDD2]">
                {displayError}
              </p>
            ) : null}

            {state.message ? (
              <p role="status" className="mt-4 rounded-xl bg-[#66BB6A]/20 px-4 py-3 text-center text-[14px] font-semibold text-[#C8E6C9]">
                {state.message}
              </p>
            ) : null}

            <form action={signInWithGoogle} className="duck-stagger-2 mt-6 flex flex-col">
              <input type="hidden" name="callbackUrl" value={callbackUrl} />
              <button
                type="submit"
                className="duck-btn-shine flex h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#FFFBF2] text-[16px] font-bold text-[#141A33] shadow-sm transition active:scale-[0.97]"
              >
                <GoogleIcon colorful />
                เข้าสู่ระบบด้วย Google
              </button>
            </form>

            <div className="duck-stagger-2 my-4 flex items-center gap-3 text-[13px] text-[#7E8BB3]">
              <span className="h-px flex-1 bg-white/15" />
              <span>หรือใช้อีเมล</span>
              <span className="h-px flex-1 bg-white/15" />
            </div>

            <form action={action} className="duck-stagger-3 flex flex-col gap-3.5">
              <input type="hidden" name="callbackUrl" value={callbackUrl} />
              <input
                type="email"
                name="email"
                required
                placeholder="อีเมลของคุณ"
                autoComplete="email"
                aria-label="อีเมลของคุณ"
                onFocus={() => setLookingDown(true)}
                onBlur={() => setLookingDown(false)}
                className="h-[54px] w-full rounded-2xl border border-white/15 bg-white/10 px-4 text-[16px] font-medium text-white placeholder:text-[#98A4CC] outline-none transition focus:border-[#F7C948] focus:bg-white/15"
              />
              <button
                type="submit"
                disabled={pending}
                className="duck-btn-shine flex h-[58px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#F7C948] text-[17px] font-bold text-[#141A33] shadow-sm transition active:scale-[0.97] disabled:opacity-60"
              >
                {pending ? "กำลังส่งลิงก์…" : "ส่งลิงก์เข้าสู่ระบบ"}
              </button>
            </form>

            <p className="duck-stagger-3 mt-6 text-center text-[15px] text-[#A9B4D8]">
              ยังไม่มีบัญชี?{" "}
              <button
                type="button"
                onClick={() => setStep("signup")}
                className="cursor-pointer font-bold text-[#F7C948] underline underline-offset-2"
              >
                สมัครสมาชิก
              </button>
            </p>
          </div>
        </section>
      )}
    </div>
  );

  // =========================================================================
  // 2) DESKTOP VIEW (md+): คลีน ไม่มี AI slop เป็ดใหญ่เต็มครึ่งจอ!
  // =========================================================================
  const desktopLeftBg =
    step === "signup"
      ? "bg-[#F7C948] text-[#282B4A]"
      : step === "login"
        ? "bg-[#141A33] text-[#FFFBF2]"
        : "bg-[#FCF8ED] text-[#282B4A]";

  const desktopRightBg = step === "login" ? "bg-[#F7F5EE]" : "bg-[#FFFFFF]";

  const desktopView = (
    <div className="hidden min-h-dvh w-full md:grid md:grid-cols-2">
      {/* ฝั่งซ้าย: ครึ่งหนึ่งของจอเป็นเจ้าเป็ดขนาดใหญ่เต็มตา ไม่มีข้อความ/ป้ายรก */}
      <aside
        className={`relative flex min-h-dvh flex-col justify-between overflow-hidden transition-colors duration-500 ${desktopLeftBg}`}
      >
        {step === "choice" ? (
          <>
            {/* วงกลมตกแต่งเฉพาะมุมบน ไม่ทับข้อความเด็ดขาด */}
            <div className="pointer-events-none relative h-[120px] w-full shrink-0" aria-hidden="true">
              <div className="duck-blob-1 absolute -left-16 -top-16 size-[210px] rounded-full bg-[#F6C344]" />
              <div className="duck-blob-2 absolute right-[130px] top-[24px] size-[68px] rounded-full bg-[#282B4A]" />
              <div className="duck-blob-3 absolute -right-14 top-[18px] size-[145px] rounded-full bg-[#8BA4F9]" />
            </div>

            <div key="d-left-choice" className="duck-card-enter relative z-10 px-12 pt-4 text-left lg:px-16">
              <h2 className="text-[46px] font-bold leading-[1.12] tracking-tight text-[#282B4A] lg:text-[54px]">
                มาเคลียร์งาน
                <br />
                กันเถอะ!
              </h2>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-[#5E5A4F]">
                บอกลาการผัดวันประกันพรุ่ง จัดการงานทีมให้สนุกและลื่นไหลไปกับเจ้าเป็ด
              </p>
            </div>

            {/* เป็ดใหญ่เต็มความกว้างครึ่งจอ ชิดขอบล่างสนิท */}
            <div className="relative z-10 mt-auto w-full shrink-0">
              <PeekingDuck hoverBtn={hoverBtn} />
            </div>
          </>
        ) : step === "signup" ? (
          <div
            key="d-left-signup"
            className="duck-card-enter relative z-10 my-auto flex flex-col items-center px-10 text-center"
          >
            <SignUpDuckHeader lookingDown={lookingDown} sizeClass="w-[82%] max-w-[540px]" />
            <h2 className="mt-6 text-[42px] font-bold leading-tight tracking-tight text-[#282B4A] lg:text-[48px]">
              พร้อมโฟกัสหรือยัง?
            </h2>
          </div>
        ) : (
          <div
            key="d-left-login"
            className="duck-card-enter relative z-10 my-auto flex flex-col items-center px-10 text-center"
          >
            <LogInDuckHeader lookingDown={lookingDown} sizeClass="w-[82%] max-w-[540px]" />
            <h2 className="mt-6 text-[42px] font-bold leading-tight tracking-tight text-[#FFFBF2] lg:text-[48px]">
              ยินดีต้อนรับกลับมา!
            </h2>
          </div>
        )}
      </aside>

      {/* ฝั่งขวา: แผงเลือก / ฟอร์มขนาดใหญ่ชัดเจน ไม่เล็กจมหายบนจอคอม */}
      <section
        className={`relative flex flex-col justify-center px-10 py-12 transition-colors duration-500 lg:px-16 ${desktopRightBg}`}
      >
        <div className="mx-auto w-full max-w-[440px]">
          {step === "choice" ? (
            <div key="d-right-choice" className="duck-card-enter flex flex-col">
              <h1 className="duck-stagger-1 text-[38px] font-bold tracking-tight text-[#282B4A]">
                เลือกวิธีเข้าใช้งาน
              </h1>
              <p className="duck-stagger-2 mt-2.5 text-[16px] leading-relaxed text-[#625E53]">
                คุณมีบัญชีอยู่แล้ว หรืออยากสร้างบัญชีใหม่?
              </p>

              <div className="duck-stagger-3 mt-9 flex flex-col gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setHoverBtn(null);
                    setStep("signup");
                  }}
                  onMouseEnter={() => setHoverBtn("signup")}
                  onMouseLeave={() => setHoverBtn(null)}
                  className="duck-btn-shine flex h-[60px] w-full cursor-pointer items-center justify-between rounded-2xl bg-[#282B4A] px-7 text-[17px] font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#363A5E] hover:shadow-md active:scale-[0.98]"
                >
                  <span>สมัครสมาชิก (Sign Up)</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHoverBtn(null);
                    setStep("login");
                  }}
                  onMouseEnter={() => setHoverBtn("login")}
                  onMouseLeave={() => setHoverBtn(null)}
                  className="flex h-[60px] w-full cursor-pointer items-center justify-between rounded-2xl border-2 border-[#E5AE32] bg-[#FFFDF7] px-7 text-[17px] font-bold text-[#B96A12] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FFF5D9] hover:shadow-sm active:scale-[0.98]"
                >
                  <span>เข้าสู่ระบบ (Log In)</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          ) : step === "signup" ? (
            <div key="d-right-signup" className="duck-card-enter flex flex-col">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep("choice")}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#FCF8ED] px-4 py-1.5 text-[13px] font-semibold text-[#6B4E0B] ring-1 ring-[#EDE1BF] transition hover:-translate-x-0.5 hover:bg-[#FFF2CC]"
                >
                  ← กลับ
                </button>
                <span className="rounded-full bg-[#FFF5D6] px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[#B96A12]">
                  Sign Up
                </span>
              </div>

              <h1 className="duck-stagger-1 mt-6 text-[34px] font-bold tracking-tight text-[#282B4A]">
                สร้างบัญชีใหม่
              </h1>
              <p className="duck-stagger-1 mt-1.5 text-[15px] text-[#625E53]">
                กรอกชื่อและอีเมล ระบบจะส่งลิงก์ยืนยันให้ทันที
              </p>

              {displayError ? (
                <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-2.5 text-[13.5px] font-semibold text-[#C62828]">
                  {displayError}
                </p>
              ) : null}

              {state.message ? (
                <p role="status" className="mt-4 rounded-xl bg-[#EAF7ED] px-4 py-3 text-[13.5px] font-semibold text-[#1B5E20]">
                  {state.message}
                </p>
              ) : null}

              <form action={action} className="duck-stagger-2 mt-6 flex flex-col gap-4">
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-[#3C382E]">
                  ชื่อของคุณ
                  <input
                    type="text"
                    name="name"
                    placeholder="เช่น น้องเป็ด หรือชื่อเล่น"
                    autoComplete="name"
                    onFocus={() => setLookingDown(true)}
                    onBlur={() => setLookingDown(false)}
                    className="h-[54px] w-full rounded-2xl border-2 border-[#EFE5C9] bg-[#FCF8ED] px-4 text-[15.5px] font-medium text-[#282B4A] placeholder:text-[#9A8E74] outline-none transition focus:border-[#F6BE45] focus:bg-white"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-[#3C382E]">
                  อีเมล
                  <input
                    type="email"
                    name="email"
                    required
                    placeholder="you@example.com"
                    autoComplete="email"
                    onFocus={() => setLookingDown(true)}
                    onBlur={() => setLookingDown(false)}
                    className="h-[54px] w-full rounded-2xl border-2 border-[#EFE5C9] bg-[#FCF8ED] px-4 text-[15.5px] font-medium text-[#282B4A] placeholder:text-[#9A8E74] outline-none transition focus:border-[#F6BE45] focus:bg-white"
                  />
                </label>
                <button
                  type="submit"
                  disabled={pending}
                  className="duck-btn-shine mt-1 flex h-[56px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#C96B14] text-[16px] font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#B45D0E] hover:shadow-md active:scale-[0.98] disabled:opacity-60"
                >
                  {pending ? "กำลังส่งลิงก์…" : "เริ่มลุยเลย! (ส่งลิงก์สมัคร)"}
                </button>
              </form>

              <div className="duck-stagger-3 my-5 flex items-center gap-3 text-[13px] text-[#8E8778]">
                <span className="h-px flex-1 bg-[#EAE4D3]" />
                <span>หรือสมัครเร็วด้วย</span>
                <span className="h-px flex-1 bg-[#EAE4D3]" />
              </div>

              <form action={signInWithGoogle} className="duck-stagger-3 flex flex-col">
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
                <button
                  type="submit"
                  className="duck-btn-shine flex h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#EE5A4F] text-[15.5px] font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#DC4A3F] hover:shadow-md active:scale-[0.98]"
                >
                  <GoogleIcon />
                  สมัครด้วย Google
                </button>
              </form>

              <p className="duck-stagger-3 mt-6 text-center text-[14.5px] text-[#625E53]">
                มีบัญชีอยู่แล้ว?{" "}
                <button
                  type="button"
                  onClick={() => setStep("login")}
                  className="cursor-pointer font-bold text-[#282B4A] underline underline-offset-2 hover:opacity-80"
                >
                  เข้าสู่ระบบ
                </button>
              </p>
            </div>
          ) : (
            <div key="d-right-login" className="duck-card-enter flex flex-col rounded-[30px] border border-[#E6E2D6] bg-white p-9 shadow-[0_18px_50px_-20px_rgba(20,26,51,0.16)]">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep("choice")}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#F2F3F7] px-4 py-1.5 text-[13px] font-semibold text-[#141A33] transition hover:-translate-x-0.5 hover:bg-[#E6E8F0]"
                >
                  ← กลับ
                </button>
                <span className="rounded-full bg-[#141A33] px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[#F7C948]">
                  Log In
                </span>
              </div>

              <h1 className="duck-stagger-1 mt-6 text-[32px] font-bold tracking-tight text-[#141A33]">
                เข้าสู่ระบบ
              </h1>
              <p className="duck-stagger-1 mt-1 text-[14.5px] text-[#62687C]">
                เลือกเข้าด้วย Google หรือรับลิงก์ทางอีเมลของคุณ
              </p>

              {displayError ? (
                <p role="alert" className="mt-4 rounded-xl bg-[#FDECEC] px-4 py-2.5 text-[13.5px] font-semibold text-[#C62828]">
                  {displayError}
                </p>
              ) : null}

              {state.message ? (
                <p role="status" className="mt-4 rounded-xl bg-[#EAF7ED] px-4 py-3 text-[13.5px] font-semibold text-[#1B5E20]">
                  {state.message}
                </p>
              ) : null}

              <form action={signInWithGoogle} className="duck-stagger-2 mt-6 flex flex-col">
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
                <button
                  type="submit"
                  className="duck-btn-shine flex h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-[#E2E5EE] bg-white text-[15.5px] font-bold text-[#141A33] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141A33] hover:bg-[#FAFBFD] active:scale-[0.98]"
                >
                  <GoogleIcon colorful />
                  เข้าสู่ระบบด้วย Google
                </button>
              </form>

              <div className="duck-stagger-2 my-5 flex items-center gap-3 text-[13px] text-[#8A90A6]">
                <span className="h-px flex-1 bg-[#E7E9F0]" />
                <span>หรือใช้อีเมล</span>
                <span className="h-px flex-1 bg-[#E7E9F0]" />
              </div>

              <form action={action} className="duck-stagger-3 flex flex-col gap-4">
                <input type="hidden" name="callbackUrl" value={callbackUrl} />
                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-[#2A314D]">
                  อีเมลของคุณ
                  <input
                    type="email"
                    name="email"
                    required
                    placeholder="you@example.com"
                    autoComplete="email"
                    onFocus={() => setLookingDown(true)}
                    onBlur={() => setLookingDown(false)}
                    className="h-[54px] w-full rounded-2xl border-2 border-[#E2E5EE] bg-[#F7F8FC] px-4 text-[15.5px] font-medium text-[#141A33] placeholder:text-[#8E95AD] outline-none transition focus:border-[#141A33] focus:bg-white"
                  />
                </label>
                <button
                  type="submit"
                  disabled={pending}
                  className="duck-btn-shine flex h-[56px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#141A33] text-[16px] font-bold text-[#F7C948] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1F284D] hover:shadow-md active:scale-[0.98] disabled:opacity-60"
                >
                  {pending ? "กำลังส่งลิงก์…" : "ส่งลิงก์เข้าสู่ระบบ"}
                </button>
              </form>

              <p className="duck-stagger-3 mt-6 text-center text-[14.5px] text-[#62687C]">
                ยังไม่มีบัญชี?{" "}
                <button
                  type="button"
                  onClick={() => setStep("signup")}
                  className="cursor-pointer font-bold text-[#B96A12] underline underline-offset-2 hover:opacity-80"
                >
                  สมัครสมาชิก
                </button>
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );

  return (
    <>
      {mobileView}
      {desktopView}
    </>
  );
}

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
      className="pointer-events-none absolute left-1/2 top-2 z-20 select-none"
      aria-hidden="true"
    >
      <span
        className={`duck-quack-bubble inline-block whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-bold shadow-md ${
          dark ? "bg-[#F7C948] text-[#141A33]" : "bg-[#12172E] text-[#FFFBF2]"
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
          className="duck-particle absolute left-0 top-0 text-[15px]"
        >
          {p.emoji}
        </span>
      ))}
    </div>
  );
}

/** เจ้าเป็ดโผล่จากขอบล่างของการ์ดแรก — ขยับตามปุ่มที่ชี้ กะพริบตา และจิ้มให้ร้องก้าบได้ */
function PeekingDuck({
  hoverBtn,
}: {
  hoverBtn: "signup" | "login" | null;
}) {
  const { quackCount, quacking, quackText, triggerQuack } = useDuckQuack();
  const eyeShiftX = hoverBtn === "signup" ? -3 : hoverBtn === "login" ? 3 : 0;
  const eyeShiftY = hoverBtn ? -3 : 0;

  return (
    <button
      type="button"
      onClick={triggerQuack}
      aria-label="จิ้มเจ้าเป็ด"
      title="ลองจิ้มเจ้าเป็ดดูสิ!"
      className={`duck-peek-in group relative block w-full cursor-pointer border-0 bg-transparent p-0 outline-none transition-transform duration-300 ${
        hoverBtn ? "-translate-y-2.5 scale-[1.03]" : "hover:-translate-y-1.5"
      }`}
    >
      <QuackBurst quackCount={quackCount} quacking={quacking} quackText={quackText} />
      <svg
        key={quacking ? `q-${quackCount}` : "idle"}
        viewBox="0 0 360 155"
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
          d="M-12 160 C25 56, 102 32, 180 32 C258 32, 335 56, 372 160 Z"
          fill="#FFFBF2"
          stroke="#EFE5CE"
          strokeWidth="3"
        />
        {/* แก้มชมพูขึ้นตอนชี้ปุ่มหรือจิ้มเป็ด */}
        <ellipse
          cx="95"
          cy="114"
          rx="15"
          ry="8"
          fill="#FFAB91"
          className="transition-opacity duration-300"
          opacity={hoverBtn || quacking ? 0.6 : 0.25}
        />
        <ellipse
          cx="265"
          cy="114"
          rx="15"
          ry="8"
          fill="#FFAB91"
          className="transition-opacity duration-300"
          opacity={hoverBtn || quacking ? 0.6 : 0.25}
        />
        {/* ตาเป็ดกะพริบได้ + เหลือบมองตามปุ่ม */}
        <g
          style={{ transform: `translate(${eyeShiftX}px, ${eyeShiftY}px)` }}
          className="transition-transform duration-300"
        >
          <g className="duck-blink">
            <ellipse cx="122" cy="90" rx="14" ry="19" fill="#0D0F17" />
            <circle cx="117" cy="83" r="3.5" fill="#FFFFFF" opacity="0.9" />
          </g>
          <g className="duck-blink">
            <ellipse cx="238" cy="92" rx="14" ry="19" fill="#0D0F17" />
            <circle cx="233" cy="85" r="3.5" fill="#FFFFFF" opacity="0.9" />
          </g>
        </g>
        {/* เงาใต้ปาก + ปากเป็ดขยับตอนร้องก้าบ */}
        <ellipse cx="180" cy="134" rx="50" ry="17" fill="#E0E1E6" />
        <g className={quacking ? "duck-beak-quack" : ""}>
          <ellipse cx="180" cy="126" rx="58" ry="20" fill="#D97A22" />
          <ellipse cx="180" cy="126" rx="49" ry="13.5" fill="#F6BE45" />
        </g>
      </svg>
    </button>
  );
}

/** หน้าเจ้าเป็ดสดใสมีแก้มแดง + ประกายวิ้ง (สำหรับการ์ดสมัครสมาชิก โทนเหลืองทอง) */
function SignUpDuckHeader({ lookingDown }: { lookingDown: boolean }) {
  const { quackCount, quacking, quackText, triggerQuack } = useDuckQuack();

  return (
    <button
      type="button"
      onClick={triggerQuack}
      aria-label="จิ้มเจ้าเป็ด"
      title="จิ้มเจ้าเป็ดสิ ก้าบ!"
      className="relative mx-auto block cursor-pointer border-0 bg-transparent p-0 outline-none"
    >
      <QuackBurst quackCount={quackCount} quacking={quacking} quackText={quackText} />
      <svg
        key={quacking ? `su-${quackCount}` : "su-idle"}
        viewBox="0 0 280 154"
        className={`pointer-events-none mx-auto block w-[240px] select-none ${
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
        {/* ตาเป็ดกะพริบ + เหลือบมองลงตอนพิมพ์ */}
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

/** หน้าเจ้าเป็ดกลางคืนสุดคูล (สำหรับการ์ดเข้าสู่ระบบ โทนกรมท่าเข้ม) */
function LogInDuckHeader({ lookingDown }: { lookingDown: boolean }) {
  const { quackCount, quacking, quackText, triggerQuack } = useDuckQuack();

  return (
    <button
      type="button"
      onClick={triggerQuack}
      aria-label="จิ้มเจ้าเป็ด"
      title="จิ้มเจ้าเป็ดสิ ก้าบ!"
      className="relative mx-auto block cursor-pointer border-0 bg-transparent p-0 outline-none"
    >
      <QuackBurst quackCount={quackCount} quacking={quacking} quackText={quackText} dark />
      <svg
        key={quacking ? `li-${quackCount}` : "li-idle"}
        viewBox="0 0 280 156"
        className={`pointer-events-none mx-auto block w-[240px] select-none ${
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
      <svg viewBox="0 0 48 48" className="size-4 shrink-0" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.1 5.5c4.2-3.9 6.6-9.6 6.6-16.9z" />
        <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.7l7.9-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.6 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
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

  // 1) หน้าเลือกก่อน: สมัครสมาชิก (Sign Up) หรือ เข้าสู่ระบบ (Log In)
  if (step === "choice") {
    return (
      <section
        key="choice"
        aria-label="เลือกวิธีเข้าใช้งาน"
        className="duck-card-enter relative flex w-full max-w-[360px] flex-col overflow-hidden rounded-[36px] border border-[#EDE3CB] bg-[#FCF8ED] shadow-[0_24px_60px_-15px_rgba(18,23,46,0.22)]"
      >
        {/* วงกลมลอยเบาๆ ด้านบน (ให้ section ด้านนอกเป็นตัวตัดขอบ จะไม่กินขอบล่างวงกลม) */}
        <div className="relative h-[132px] w-full" aria-hidden="true">
          <div className="duck-blob-1 absolute -left-10 -top-12 size-[168px] rounded-full bg-[#F6C344]" />
          <div className="duck-blob-2 absolute left-[156px] top-[26px] size-[66px] rounded-full bg-[#12172E]" />
          <div className="duck-blob-3 absolute -right-10 top-[24px] size-[116px] rounded-full bg-[#8BA4F9]" />
        </div>

        <div className="flex flex-col px-7 pb-3 pt-4">
          <h1 className="duck-stagger-1 text-[30px] font-bold leading-[1.18] tracking-tight text-[#12172E]">
            มาเคลียร์งาน
            <br />
            กันเถอะ!
          </h1>
          <p className="duck-stagger-2 mt-2.5 text-[13.5px] leading-relaxed text-[#625E53]">
            บอกลาการผัดวันประกันพรุ่ง
            <br />
            จัดการงานทีมให้สนุกและลื่นไหลไปกับเจ้าเป็ด
          </p>

          <div className="duck-stagger-3 mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                setHoverBtn(null);
                setStep("signup");
              }}
              onMouseEnter={() => setHoverBtn("signup")}
              onMouseLeave={() => setHoverBtn(null)}
              className="duck-btn-shine flex h-12 w-full cursor-pointer items-center justify-center rounded-2xl bg-[#12172E] text-[15px] font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1D2445] hover:shadow-md active:scale-[0.97]"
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
              className="flex h-12 w-full cursor-pointer items-center justify-center rounded-2xl border-2 border-[#E5AE32] bg-white/85 text-[15px] font-semibold text-[#B96A12] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FFF5D9] hover:shadow-sm active:scale-[0.97]"
            >
              เข้าสู่ระบบ (Log In)
            </button>
          </div>
        </div>

        <div className="mt-4">
          <PeekingDuck hoverBtn={hoverBtn} />
        </div>
      </section>
    );
  }

  // 2) หน้าสมัครสมาชิก (Sign Up): โทนเหลืองทองสดใส สนุก มีช่องกรอกชื่อ + อีเมล
  if (step === "signup") {
    return (
      <section
        key="signup"
        aria-label="สมัครสมาชิก"
        className="duck-card-enter relative flex w-full max-w-[360px] flex-col overflow-hidden rounded-[36px] bg-[#F7C948] px-7 pb-7 pt-5 text-[#12172E] shadow-[0_24px_60px_-15px_rgba(18,23,46,0.25)]"
      >
        <div className="mb-1 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep("choice")}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#E5B32E]/75 px-3 py-1 text-[12px] font-semibold text-[#473306] transition hover:-translate-x-0.5 hover:bg-[#DBA620]"
          >
            ← กลับ
          </button>
          <span className="rounded-full bg-[#FFFBF2]/85 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#B96A12] shadow-xs">
            Sign Up
          </span>
        </div>

        <SignUpDuckHeader lookingDown={lookingDown} />

        <h1 className="duck-stagger-1 mt-3 text-center text-[25px] font-bold tracking-tight text-[#12172E]">
          พร้อมโฟกัสหรือยัง?
        </h1>
        <p className="duck-stagger-1 mt-1 text-center text-[12.5px] text-[#5C4107]">
          สร้างบัญชีใหม่เพื่อเริ่มจัดการงานกับทีม
        </p>

        {displayError ? (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-white/85 px-3.5 py-2 text-center text-[12.5px] font-semibold text-[#C62828]"
          >
            {displayError}
          </p>
        ) : null}

        {state.message ? (
          <p
            role="status"
            className="mt-3 rounded-xl bg-white/90 px-3.5 py-2.5 text-center text-[12.5px] font-semibold text-[#1B5E20]"
          >
            {state.message}
          </p>
        ) : null}

        <form action={action} className="duck-stagger-2 mt-4 flex flex-col gap-2.5">
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <input
            type="text"
            name="name"
            placeholder="ชื่อของคุณ"
            autoComplete="name"
            aria-label="ชื่อของคุณ"
            onFocus={() => setLookingDown(true)}
            onBlur={() => setLookingDown(false)}
            className="h-11 w-full rounded-xl bg-[#E4B22D]/75 px-4 text-[14px] font-medium text-[#12172E] placeholder:text-[#6B4E0B]/80 outline-none ring-2 ring-transparent transition-all duration-200 focus:scale-[1.01] focus:bg-[#FFFBF2] focus:ring-[#D97A22]"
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
            className="h-11 w-full rounded-xl bg-[#E4B22D]/75 px-4 text-[14px] font-medium text-[#12172E] placeholder:text-[#6B4E0B]/80 outline-none ring-2 ring-transparent transition-all duration-200 focus:scale-[1.01] focus:bg-[#FFFBF2] focus:ring-[#D97A22]"
          />

          <button
            type="submit"
            disabled={pending}
            className="duck-btn-shine mt-1 flex h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-[#C96B14] text-[15px] font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#B45D0E] hover:shadow-md active:scale-[0.97] disabled:opacity-60"
          >
            {pending ? "กำลังส่งลิงก์…" : "เริ่มลุยเลย! (ส่งลิงก์สมัคร)"}
          </button>
        </form>

        <form action={signInWithGoogle} className="duck-stagger-3 mt-2.5 flex flex-col">
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <button
            type="submit"
            className="duck-btn-shine flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#EE5A4F] text-[14px] font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#DC4A3F] hover:shadow-md active:scale-[0.97]"
          >
            <GoogleIcon />
            สมัครด้วย Google
          </button>
        </form>

        <p className="duck-stagger-3 mt-4 text-center text-[12.5px] text-[#5C4107]">
          มีบัญชีอยู่แล้ว?{" "}
          <button
            type="button"
            onClick={() => setStep("login")}
            className="cursor-pointer font-bold text-[#12172E] underline underline-offset-2 hover:opacity-80"
          >
            เข้าสู่ระบบ
          </button>
        </p>
      </section>
    );
  }

  // 3) หน้าเข้าสู่ระบบ (Log In): โทนกรมท่าเข้มสุขุม ตัดกับหน้า Sign Up ชัดเจน
  return (
    <section
      key="login"
      aria-label="เข้าสู่ระบบ"
      className="duck-card-enter relative flex w-full max-w-[360px] flex-col overflow-hidden rounded-[36px] bg-[#141A33] px-7 pb-7 pt-5 text-[#FFFBF2] shadow-[0_24px_60px_-15px_rgba(10,14,30,0.45)]"
    >
      <div className="mb-1 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setStep("choice")}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-[#D6DDF5] transition hover:-translate-x-0.5 hover:bg-white/20"
        >
          ← กลับ
        </button>
        <span className="rounded-full bg-[#F7C948]/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#F7C948]">
          Log In
        </span>
      </div>

      <LogInDuckHeader lookingDown={lookingDown} />

      <h1 className="duck-stagger-1 mt-3 text-center text-[25px] font-bold tracking-tight text-[#FFFBF2]">
        ยินดีต้อนรับกลับมา!
      </h1>
      <p className="duck-stagger-1 mt-1 text-center text-[12.5px] text-[#A9B4D8]">
        เข้าสู่ระบบด้วยอีเมลหรือบัญชี Google ของคุณ
      </p>

      {displayError ? (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-[#EF5350]/20 px-3.5 py-2 text-center text-[12.5px] font-semibold text-[#FFCDD2]"
        >
          {displayError}
        </p>
      ) : null}

      {state.message ? (
        <p
          role="status"
          className="mt-3 rounded-xl bg-[#66BB6A]/20 px-3.5 py-2.5 text-center text-[12.5px] font-semibold text-[#C8E6C9]"
        >
          {state.message}
        </p>
      ) : null}

      <form action={signInWithGoogle} className="duck-stagger-2 mt-5 flex flex-col">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <button
          type="submit"
          className="duck-btn-shine flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#FFFBF2] text-[14px] font-bold text-[#141A33] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F5EEDB] hover:shadow-md active:scale-[0.97]"
        >
          <GoogleIcon colorful />
          เข้าสู่ระบบด้วย Google
        </button>
      </form>

      <div className="duck-stagger-2 my-3.5 flex items-center gap-3 text-[11.5px] text-[#7E8BB3]">
        <span className="h-px flex-1 bg-white/15" />
        <span>หรือใช้อีเมล</span>
        <span className="h-px flex-1 bg-white/15" />
      </div>

      <form action={action} className="duck-stagger-3 flex flex-col gap-3">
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
          className="h-11 w-full rounded-xl border border-white/15 bg-white/10 px-4 text-[14px] font-medium text-white placeholder:text-[#98A4CC] outline-none transition-all duration-200 focus:scale-[1.01] focus:border-[#F7C948] focus:bg-white/15"
        />
        <button
          type="submit"
          disabled={pending}
          className="duck-btn-shine flex h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-[#F7C948] text-[15px] font-bold text-[#141A33] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E7B736] hover:shadow-md active:scale-[0.97] disabled:opacity-60"
        >
          {pending ? "กำลังส่งลิงก์…" : "ส่งลิงก์เข้าสู่ระบบ"}
        </button>
      </form>

      <p className="duck-stagger-3 mt-4 text-center text-[12.5px] text-[#A9B4D8]">
        ยังไม่มีบัญชี?{" "}
        <button
          type="button"
          onClick={() => setStep("signup")}
          className="cursor-pointer font-bold text-[#F7C948] underline underline-offset-2 hover:opacity-85"
        >
          สมัครสมาชิก
        </button>
      </p>
    </section>
  );
}

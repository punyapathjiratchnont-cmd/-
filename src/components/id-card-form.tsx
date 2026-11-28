"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { saveProfile } from "@/app/welcome/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toForm, type Values } from "@/hooks/use-action";
import { browserDb } from "@/hooks/use-work";
import { FORMS } from "@/lib/schemas";
import { ACTION, CARD, ERR } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** สีบัตรที่เลือกได้ (ตรงกับ check constraint ในฐานข้อมูล) */
export const CARD_COLORS = {
  purple: { main: "#7A4FC9", tint: "#EEE6FB", ink: "#3E2470" },
  red: { main: "#D2453B", tint: "#FBE5E2", ink: "#6E1D17" },
  green: { main: "#55794A", tint: "#E3ECD8", ink: "#2C4323" },
  sky: { main: "#2F9BD6", tint: "#DDF0FB", ink: "#11466A" },
  yellow: { main: "#D9A21B", tint: "#FBF0CF", ink: "#5C4205" },
  navy: { main: "#2B3FA8", tint: "#E1E5F8", ink: "#16205A" },
  orange: { main: "#E5762A", tint: "#FCE7D5", ink: "#6A300A" },
} as const;
type CardColor = keyof typeof CARD_COLORS;
type Phase = "idle" | "stamp" | "spin" | "done";

const colorVars = (c: CardColor) =>
  ({ "--c": CARD_COLORS[c].main, "--c-tint": CARD_COLORS[c].tint, "--c-ink": CARD_COLORS[c].ink }) as CSSProperties;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ย่อและแปลงเป็น JPEG สัดส่วน 4:5 ก่อนอัปโหลด (ตัดข้อมูลแฝงในรูป เช่น พิกัด ออกไปด้วย) */
async function toCardPhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 600;
  const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  canvas.getContext("2d")!.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", 0.85));
}

/** ช่องบนบัตร: ป้ายตัวพิมพ์ใหญ่ + ช่องแคปซูล (สไตล์บัตรพนักงาน) */
function Pill({ en, th, error, delay, className, children }: { en: string; th: string; error?: string; delay: number; className?: string; children: ReactNode }) {
  return (
    <label className={cn("card-field-in flex min-w-0 flex-col gap-0.5", className)} style={{ animationDelay: `${delay}ms` }}>
      <span className="truncate whitespace-nowrap pl-3 text-[10px] font-extrabold tracking-[0.14em] text-[var(--c-ink)] transition-colors duration-700">
        {en} <span className="font-semibold tracking-normal opacity-60">{th}</span>
      </span>
      {children}
      {error ? <span role="alert" className="pl-3 text-[12px] font-semibold text-[#C62828]">{error}</span> : null}
    </label>
  );
}

const pill =
  "h-10 w-full min-w-0 rounded-full border-0 bg-[var(--c-tint)] px-4 text-[15px] font-semibold text-[var(--c-ink)] outline-none ring-2 ring-transparent transition-all duration-300 placeholder:font-medium placeholder:text-[var(--c-ink)]/45 focus:scale-[1.02] focus:bg-white focus:ring-[var(--c)] aria-invalid:ring-[#C62828]";

/** รูปคนเงา (ยังไม่ใส่รูป) */
function Silhouette() {
  return (
    <svg viewBox="0 0 100 125" className="absolute inset-0 size-full" aria-hidden="true">
      <rect width="100" height="125" fill="var(--c-tint)" />
      <circle cx="50" cy="48" r="20" fill="var(--c)" opacity="0.35" />
      <path d="M12 125c0-24 17-40 38-40s38 16 38 40z" fill="var(--c)" opacity="0.35" />
    </svg>
  );
}

/** ชิปทองบนบัตร */
function Chip() {
  return (
    <svg viewBox="0 0 64 48" className="h-11 w-14" aria-hidden="true">
      <defs>
        <linearGradient id="chip-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F4DB8E" />
          <stop offset="0.5" stopColor="#D8AE4A" />
          <stop offset="1" stopColor="#F1D27A" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="61" height="45" rx="9" fill="url(#chip-gold)" stroke="#B88A2A" strokeWidth="2" />
      <path d="M1.5 16h18c4 0 6 3 6 8s-2 8-6 8h-18M62.5 16h-18c-4 0-6 3-6 8s2 8 6 8h18M25.5 1.5v14M38.5 1.5v14M25.5 32.5v14M38.5 32.5v14" fill="none" stroke="#B88A2A" strokeWidth="1.6" />
    </svg>
  );
}

/** บาร์โค้ดประจำตัว (สร้างจากรหัสผู้ใช้ เลยไม่ซ้ำกัน) */
function Barcode({ seed }: { seed: string }) {
  const bars = useMemo(() => {
    const out: { x: number; w: number }[] = [];
    let x = 0;
    for (let i = 0; x < 150; i++) {
      const code = seed.charCodeAt(i % seed.length) + i * 7;
      const w = 1 + (code % 3);
      out.push({ x, w });
      x += w + 1 + ((code >> 2) % 2);
    }
    return out;
  }, [seed]);
  return (
    <svg viewBox="0 0 150 30" className="h-8 w-[150px]" aria-hidden="true">
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y="0" width={b.w} height="30" fill="currentColor" />
      ))}
    </svg>
  );
}

/** ตราประทับ "อนุมัติ" */
function Stamp() {
  return (
    <svg viewBox="0 0 160 160" className="size-full" aria-hidden="true">
      <defs>
        <path id="stamp-top" d="M30 80a50 50 0 0 1 100 0" />
        <path id="stamp-bottom" d="M26 80a54 54 0 0 0 108 0" />
      </defs>
      <g fill="none" stroke="#C2362C">
        <circle cx="80" cy="80" r="74" strokeWidth="6" />
        <circle cx="80" cy="80" r="64" strokeWidth="2.5" />
      </g>
      <text fill="#C2362C" fontSize="15" fontWeight="800" letterSpacing="3">
        <textPath href="#stamp-top" startOffset="50%" textAnchor="middle">{CARD.stampTop}</textPath>
      </text>
      <text fill="#C2362C" fontSize="13" fontWeight="800" letterSpacing="4">
        <textPath href="#stamp-bottom" startOffset="50%" textAnchor="middle">{CARD.stampBottom}</textPath>
      </text>
      <rect x="18" y="62" width="124" height="38" rx="6" fill="#FBF8EC" stroke="#C2362C" strokeWidth="3" />
      <text x="80" y="90" textAnchor="middle" fill="#C2362C" fontSize="27" fontWeight="900">{CARD.stampMain}</text>
    </svg>
  );
}

/** ประกายรอบบัตรหลังหมุนเสร็จ */
function Burst({ color }: { color: CardColor }) {
  const dots = Array.from({ length: 18 }, (_, i) => {
    const angle = (i / 18) * Math.PI * 2;
    const dist = 170 + (i % 3) * 45;
    return { dx: `${Math.cos(angle) * dist}px`, dy: `${Math.sin(angle) * dist * 0.7}px`, size: 8 + (i % 4) * 4, gold: i % 3 === 0 };
  });
  return (
    <div className="pointer-events-none absolute inset-0 z-30" aria-hidden="true">
      {dots.map((d, i) => (
        <span
          key={i}
          className="card-burst absolute top-1/2 left-1/2 rounded-full"
          style={{ width: d.size, height: d.size, background: d.gold ? "#F2C14E" : CARD_COLORS[color].main, ["--dx" as string]: d.dx, ["--dy" as string]: d.dy, animationDelay: `${(i % 5) * 40}ms` }}
        />
      ))}
    </div>
  );
}

export function IdCardForm({ userId, email, next, photoUrl, defaults }: { userId: string; email: string; next: string; photoUrl?: string; defaults: Values }) {
  const router = useRouter();
  // ตรวจด้วย schema เดียวกับเซิร์ฟเวอร์ (สีบัตรยังไม่ถาม จึงใส่ค่าชั่วคราวไว้ตอนตรวจ)
  const zod = zodResolver(FORMS.profile) as unknown as Resolver<Values>;
  const form = useForm<Values>({
    mode: "onTouched",
    resolver: (values, ctx, opts) => zod({ ...values, next, cardColor: values.cardColor || "green" }, ctx, opts),
    defaultValues: defaults,
  });
  const start = (defaults.cardColor as CardColor) || "green";
  const [shown, setShown] = useState<CardColor>(start);
  const [choice, setChoice] = useState<CardColor>(start);
  const [picking, setPicking] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState(photoUrl);
  const [uploading, setUploading] = useState(false);
  const fast = useRef(false);
  useEffect(() => {
    fast.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  const t = (ms: number) => (fast.current ? Math.min(ms, 150) : ms);

  const birth = String(useWatch({ control: form.control, name: "birthDate" }) ?? "");
  const year = Number(birth.slice(0, 4));
  const err = (name: string) => form.formState.errors[name]?.message as string | undefined;

  const save = useMutation({
    mutationFn: async (values: Values) => {
      const result = await saveProfile({}, toForm(values));
      if (result.error) throw new Error(result.error);
      return result;
    },
  });

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    form.clearErrors("photo");
    try {
      const blob = await toCardPhoto(file).catch(() => {
        throw new Error(ERR.badPhoto);
      });
      const { error } = await browserDb().storage.from("id-photos").upload(`${userId}/photo.jpg`, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) {
        console.error("id-photo upload", error);
        const why = error.message.toLowerCase();
        throw new Error(
          why.includes("bucket not found") ? ERR.photoNoBucket
          : why.includes("row-level security") || why.includes("unauthorized") || why.includes("jwt") ? ERR.photoDenied
          : why.includes("size") || why.includes("too large") ? ERR.photoTooBig
          : ERR.photoUpload,
        );
      }
      setPreview(URL.createObjectURL(blob));
      form.setValue("photo", "yes", { shouldValidate: true });
    } catch (error) {
      form.setError("photo", { message: error instanceof Error ? error.message : ERR.photoUpload });
    } finally {
      setUploading(false);
    }
  };

  /** ออกบัตร: ประทับตรา → บันทึก → ลอยขึ้นหมุนเปลี่ยนสี → ประกาย → ไปหน้าถัดไป */
  const issue = async (color: CardColor) => {
    setPicking(false);
    setPhase("stamp");
    try {
      // ตราประทับเล่นจนจบ (อย่างน้อย 950ms) พร้อมกับบันทึก
      await Promise.all([save.mutateAsync({ ...form.getValues(), next, cardColor: color }), wait(t(950))]);
    } catch (error) {
      setPhase("idle");
      showToast({ text: error instanceof Error ? error.message : ERR.generic, tone: "error", action: { label: ACTION.retry, run: () => issue(color) } });
      return;
    }
    setPhase("spin");
    await wait(t(480)); // บัตรหันข้าง → เปลี่ยนสีตอนนี้
    setShown(color);
    await wait(t(1150));
    setPhase("done");
    await wait(t(1400));
    router.push(next);
    router.refresh();
  };

  const busy = phase !== "idle";
  const delay = (i: number) => 250 + i * 70;

  return (
    <div className="flex flex-col items-center gap-5">
      <form
        noValidate
        onSubmit={form.handleSubmit(() => {
          setChoice(shown);
          setPicking(true);
        })}
        className="flex w-full flex-col items-center gap-5"
      >
        <div className="relative w-full [perspective:1400px]">
          {phase === "done" ? <Burst color={shown} /> : null}
          <div
            style={colorVars(shown)}
            className={cn(
              "card-in relative w-full overflow-hidden rounded-[30px] border-[3px] border-[var(--c)] bg-[#FBF8EC] text-[var(--c-ink)] transition-[border-color,box-shadow] duration-700 [transform-style:preserve-3d]",
              phase === "idle" && "shadow-[0_28px_60px_-24px_rgba(30,35,20,0.45)]",
              phase === "stamp" && "card-thud shadow-[0_28px_60px_-24px_rgba(30,35,20,0.45)]",
              phase === "spin" && "card-spin shadow-[0_40px_80px_-20px_var(--c)]",
              phase === "done" && "shadow-[0_0_0_8px_var(--c-tint),0_40px_90px_-24px_var(--c)]",
            )}
          >
            {/* ตราประทับ */}
            {busy ? (
              <>
                <span className="stamp-ring pointer-events-none absolute top-[46%] left-1/2 z-20 size-40 rounded-full border-[6px] border-[#C2362C]" aria-hidden="true" />
                <div className="stamp-drop pointer-events-none absolute top-[46%] left-1/2 z-20 size-40 mix-blend-multiply sm:size-44">
                  <Stamp />
                </div>
              </>
            ) : null}

            <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-5 p-5 [grid-template-areas:'title_photo'_'fields_fields'] sm:p-7">
              {/* หัวบัตร + ชิป */}
              <div className="flex flex-col gap-3 [grid-area:title]">
                <div className="card-title-in leading-none" style={{ animationDelay: "150ms" }}>
                  <p className="text-[46px] font-black tracking-tight text-[var(--c)] transition-colors duration-700 sm:text-[50px]">{CARD.brand}</p>
                  <p className="mt-1 text-[20px] font-extrabold tracking-wide text-[var(--c)] transition-colors duration-700">{CARD.kind}</p>
                </div>
                <Chip />
              </div>

              {/* ข้อมูล */}
              <div className="grid min-w-0 grid-cols-2 gap-x-2 gap-y-2.5 [grid-area:fields]">
                <Pill en={CARD.nameEn} th={CARD.name} error={err("name")} delay={delay(0)} className="col-span-2">
                  <input className={cn(pill, "uppercase")} maxLength={80} autoComplete="name" placeholder={CARD.namePlaceholder} aria-invalid={Boolean(err("name"))} disabled={busy} {...form.register("name")} />
                </Pill>
                <Pill en={CARD.birthEn} th={year > 1899 ? CARD.buddhistYear(year + 543) : CARD.birth} error={err("birthDate")} delay={delay(1)} className="col-span-2 min-[430px]:col-span-1">
                  <input type="date" className={pill} min="1900-01-01" autoComplete="bday" aria-invalid={Boolean(err("birthDate"))} disabled={busy} {...form.register("birthDate")} />
                </Pill>
                <Pill en={CARD.genderEn} th={CARD.gender} error={err("gender")} delay={delay(2)} className="col-span-2 min-[430px]:col-span-1">
                  <select className={pill} aria-invalid={Boolean(err("gender"))} disabled={busy} {...form.register("gender")}>
                    <option value="">{CARD.pickGender}</option>
                    {Object.entries(CARD.genders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Pill>
                <Pill en={CARD.phoneEn} th={CARD.phone} error={err("phone")} delay={delay(3)} className="col-span-2 sm:col-span-1">
                  <input type="tel" inputMode="tel" className={pill} maxLength={14} autoComplete="tel" placeholder={CARD.phonePlaceholder} aria-invalid={Boolean(err("phone"))} disabled={busy} {...form.register("phone")} />
                </Pill>
                <Pill en={CARD.schoolEn} th={CARD.school} error={err("school")} delay={delay(4)} className="col-span-2 sm:col-span-1">
                  <input className={pill} maxLength={120} autoComplete="organization" placeholder={CARD.schoolPlaceholder} aria-invalid={Boolean(err("school"))} disabled={busy} {...form.register("school")} />
                </Pill>
                <Pill en={CARD.emailEn} th={CARD.email} delay={delay(5)} className="col-span-2">
                  <input className={cn(pill, "truncate text-[14px] opacity-80 focus:scale-100")} value={email} readOnly tabIndex={-1} />
                </Pill>
              </div>

              {/* รูป */}
              <div className="flex flex-col items-center gap-1 [grid-area:photo]">
                <label
                  className={cn(
                    "card-title-in relative block h-[130px] w-[104px] cursor-pointer overflow-hidden rounded-2xl border-[3px] transition-[border-color,transform] duration-300 hover:scale-[1.03] focus-within:ring-2 focus-within:ring-[var(--c)] min-[400px]:h-[150px] min-[400px]:w-[120px] sm:h-[185px] sm:w-[148px]",
                    err("photo") ? "border-[#C62828]" : "border-[var(--c)]",
                    busy && "pointer-events-none",
                  )}
                  style={{ animationDelay: "300ms" }}
                >
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- ลิงก์ชั่วคราวจาก Storage / รูปในเครื่อง
                    <img key={preview} src={preview} alt="" className="photo-pop absolute inset-0 size-full object-cover" />
                  ) : (
                    <Silhouette />
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-[var(--c)]/85 py-1 text-center text-[11px] font-bold text-white transition-colors duration-700">
                    {uploading ? CARD.uploading : preview ? CARD.changePhoto : CARD.photo}
                  </span>
                  <input type="file" accept="image/*" aria-label={CARD.photo} className="sr-only" disabled={uploading || busy} onChange={(e) => pickPhoto(e.target.files?.[0])} />
                </label>
                <input type="hidden" {...form.register("photo")} />
                {err("photo") ? <span role="alert" className="max-w-[152px] text-center text-[12px] font-semibold text-[#C62828]">{err("photo")}</span> : null}
              </div>
            </div>

            {/* แถบล่าง */}
            <div className="flex items-center justify-between gap-3 bg-[var(--c)] px-5 py-3 text-[var(--c-tint)] transition-colors duration-700 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="hidden h-7 w-9 rounded-md border-2 border-current opacity-80 min-[400px]:block" aria-hidden="true" />
                <span className="h-8 w-px bg-current opacity-60" aria-hidden="true" />
                <p className="text-[11px] font-extrabold leading-4 tracking-[0.16em]">
                  {CARD.slogan[0]}
                  <br />
                  {CARD.slogan[1]}
                </p>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <Barcode seed={userId} />
                <span className="text-[10px] font-bold tracking-[0.2em]">{CARD.team}</span>
              </div>
            </div>
          </div>
        </div>

        <Button type="submit" size="lg" disabled={busy || uploading} className="w-full max-w-sm rounded-2xl bg-[#12172E] text-white hover:bg-[#1D2445]">
          {busy ? CARD.issuing : CARD.submit}
        </Button>
      </form>

      <p role="status" className="min-h-5 text-center text-sm font-semibold text-ink">
        {phase === "done" ? CARD.ready : ""}
      </p>
      <p className="text-center text-[12px] text-ink-2">{CARD.private}</p>

      {/* ถามสีบัตร */}
      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="rounded-3xl border-line bg-surface">
          <DialogHeader>
            <DialogTitle className="text-xl">{CARD.pickTitle}</DialogTitle>
            <DialogDescription>{CARD.pickBody}</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label={CARD.pickTitle} className="grid grid-cols-4 gap-3">
            {(Object.keys(CARD_COLORS) as CardColor[]).map((c) => {
              const active = choice === c;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setChoice(c)}
                  className={cn("flex flex-col items-center gap-1.5 rounded-2xl p-1.5 text-[13px] font-semibold transition", active ? "picker-pop" : "hover:scale-105")}
                >
                  <span
                    className={cn("relative block h-12 w-full overflow-hidden rounded-xl border-[3px] bg-[#FBF8EC] transition-shadow", active ? "shadow-[0_0_0_3px_var(--ring)]" : "")}
                    style={{ borderColor: CARD_COLORS[c].main, ["--ring" as string]: CARD_COLORS[c].main }}
                  >
                    <span className="absolute inset-x-0 bottom-0 h-3" style={{ background: CARD_COLORS[c].main }} />
                    <span className="absolute top-1.5 left-1.5 h-1.5 w-5 rounded-full" style={{ background: CARD_COLORS[c].main }} />
                    {active ? (
                      <svg viewBox="0 0 16 16" className="absolute top-1 right-1 size-4" aria-hidden="true">
                        <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke={CARD_COLORS[c].main} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : null}
                  </span>
                  {CARD.colors[c]}
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setPicking(false)}>{ACTION.cancel}</Button>
            <Button type="button" onClick={() => issue(choice)} style={{ background: CARD_COLORS[choice].main }} className="text-white">
              {CARD.pickConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

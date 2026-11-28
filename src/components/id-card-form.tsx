"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { saveProfile } from "@/app/welcome/actions";
import { AVATAR_COLORS } from "@/components/team-ui";
import { useAction, type Values } from "@/hooks/use-action";
import { browserDb } from "@/hooks/use-work";
import { FORMS } from "@/lib/schemas";
import { AVATAR, CARD, ERR } from "@/lib/th";
import { cn } from "@/lib/utils";

/** ย่อและแปลงเป็น JPEG สัดส่วน 3:4 ก่อนอัปโหลด (ตัดข้อมูลแฝงในรูป เช่น พิกัด ออกไปด้วย) */
async function toCardPhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 640;
  const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  canvas.getContext("2d")!.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", 0.85));
}

/** ช่องกรอกบนบัตร: ป้ายไทย/อังกฤษเล็กๆ แล้วพิมพ์บนเส้นประ */
function Line({ th, en, error, children, className }: { th: string; en: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col", className)}>
      <span className="text-[11px] font-semibold leading-4 text-[#2F5B8F]">
        {th} <span className="font-normal text-[#5E86B5]">{en}</span>
      </span>
      {children}
      {error ? <span role="alert" className="mt-0.5 text-[12px] font-semibold text-[#C62828]">{error}</span> : null}
    </label>
  );
}

const field =
  "min-h-11 w-full min-w-0 border-0 border-b-2 border-dashed border-[#7FAAD6] bg-transparent px-1 text-[16px] font-semibold text-[#12233F] outline-none placeholder:font-normal placeholder:text-[#7C98BC] focus:border-solid focus:border-[#E5890A] focus:bg-white/70 aria-invalid:border-[#C62828]";

export function IdCardForm({
  userId,
  email,
  next,
  photoUrl,
  defaults,
}: {
  userId: string;
  email: string;
  next: string;
  photoUrl?: string;
  defaults: Values;
}) {
  // ตรวจด้วย schema เดียวกับเซิร์ฟเวอร์ (next เป็นค่าซ่อน)
  const zod = zodResolver(FORMS.profile) as unknown as Resolver<Values>;
  const form = useForm<Values>({ resolver: (values, ctx, opts) => zod({ ...values, next }, ctx, opts), defaultValues: defaults });
  const mutation = useAction(saveProfile);
  const [preview, setPreview] = useState(photoUrl);
  const [uploading, setUploading] = useState(false);
  const birth = String(useWatch({ control: form.control, name: "birthDate" }) ?? "");
  const color = String(useWatch({ control: form.control, name: "color" }) ?? "brand");
  const errors = form.formState.errors;
  const err = (name: string) => errors[name]?.message as string | undefined;
  const year = Number(birth.slice(0, 4));

  const pickPhoto = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    form.clearErrors("photo");
    try {
      const blob = await toCardPhoto(file).catch(() => {
        throw new Error(ERR.badPhoto);
      });
      const { error } = await browserDb()
        .storage.from("id-photos")
        .upload(`${userId}/photo.jpg`, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw new Error(ERR.photoUpload);
      setPreview(URL.createObjectURL(blob));
      form.setValue("photo", "yes");
    } catch (error) {
      form.setError("photo", { message: error instanceof Error ? error.message : ERR.photoUpload });
    } finally {
      setUploading(false);
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(() => mutation.mutate({ ...form.getValues(), next }))} className="flex flex-col items-center gap-4">
      {/* บัตร: สีคงที่ทุกธีม */}
      <div className="relative w-full overflow-hidden rounded-[28px] border-4 border-white bg-gradient-to-br from-[#DDF0FF] via-[#CBE6FF] to-[#FFF1C9] text-[#12233F] shadow-[0_24px_60px_-18px_rgba(18,46,90,0.35)]">
        <span aria-hidden="true" className="absolute -right-10 -top-12 size-40 rounded-full bg-white/45" />
        <span aria-hidden="true" className="absolute -bottom-14 -left-8 size-44 rounded-full bg-[#F7C948]/30" />

        <header className="relative flex items-center gap-3 border-b-2 border-dashed border-white px-4 py-3 sm:px-6">
          <svg viewBox="0 0 48 48" className="size-11 shrink-0" aria-hidden="true">
            <circle cx="24" cy="24" r="23" fill="#F7C948" />
            <circle cx="17" cy="20" r="3.6" fill="#12172E" />
            <circle cx="31" cy="20" r="3.6" fill="#12172E" />
            <ellipse cx="24" cy="30" rx="11" ry="5.5" fill="#D97A22" />
          </svg>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold leading-6">{CARD.title}</p>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2F5B8F]">{CARD.titleEn}</p>
          </div>
          <svg viewBox="0 0 40 30" className="h-7 w-10 shrink-0" aria-hidden="true">
            <rect x="1" y="1" width="38" height="28" rx="6" fill="#F6C65A" stroke="#C99422" strokeWidth="2" />
            <path d="M1 11h11v8H1M39 11H28v8h11M12 1v28M28 1v28" fill="none" stroke="#C99422" strokeWidth="1.5" />
          </svg>
        </header>

        <div className="relative flex flex-col gap-4 px-4 py-4 sm:flex-row-reverse sm:px-6 sm:py-5">
          {/* รูปในบัตร */}
          <div className="flex shrink-0 flex-col items-center gap-1">
            <label
              className={cn(
                "relative flex h-[176px] w-[132px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed bg-white/80 text-[#2F5B8F] hover:bg-white focus-within:ring-2 focus-within:ring-[#E5890A]",
                err("photo") ? "border-[#C62828]" : "border-[#7FAAD6]",
              )}
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- ลิงก์ชั่วคราวจาก Storage / รูปในเครื่อง
                <img src={preview} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <>
                  <span aria-hidden="true" className="text-3xl">📷</span>
                  <span className="text-sm font-semibold">{CARD.photo}</span>
                </>
              )}
              {preview || uploading ? (
                <span className="absolute inset-x-0 bottom-0 bg-[#12172E]/70 py-1 text-center text-[12px] font-semibold text-white">
                  {uploading ? CARD.uploading : CARD.changePhoto}
                </span>
              ) : null}
              <input type="file" accept="image/*" aria-label={CARD.photo} className="sr-only" disabled={uploading} onChange={(e) => pickPhoto(e.target.files?.[0])} />
            </label>
            <input type="hidden" {...form.register("photo")} />
            {err("photo") ? <span role="alert" className="max-w-[140px] text-center text-[12px] font-semibold text-[#C62828]">{err("photo")}</span> : null}
          </div>

          {/* ข้อมูล */}
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-2">
            <Line th={CARD.name} en={CARD.nameEn} error={err("name")} className="col-span-2">
              <input className={cn(field, "text-[18px]")} maxLength={80} autoComplete="name" placeholder={CARD.namePlaceholder} aria-invalid={Boolean(err("name"))} {...form.register("name")} />
            </Line>
            <Line th={CARD.birth} en={CARD.birthEn} error={err("birthDate")} className="col-span-2 min-[420px]:col-span-1">
              <input type="date" className={field} min="1900-01-01" autoComplete="bday" aria-invalid={Boolean(err("birthDate"))} {...form.register("birthDate")} />
              {year > 1899 ? <span className="text-[11px] text-[#2F5B8F]">{CARD.buddhistYear(year + 543)}</span> : null}
            </Line>
            <Line th={CARD.gender} en={CARD.genderEn} error={err("gender")} className="col-span-2 min-[420px]:col-span-1">
              <select className={field} aria-invalid={Boolean(err("gender"))} {...form.register("gender")}>
                <option value="">{CARD.pickGender}</option>
                {Object.entries(CARD.genders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Line>
            <Line th={CARD.phone} en={CARD.phoneEn} error={err("phone")} className="col-span-2">
              <input type="tel" inputMode="tel" className={field} maxLength={14} autoComplete="tel" placeholder={CARD.phonePlaceholder} aria-invalid={Boolean(err("phone"))} {...form.register("phone")} />
            </Line>
            <Line th={CARD.email} en={CARD.emailEn} className="col-span-2">
              <input className={cn(field, "border-solid border-transparent text-[15px] focus:border-transparent focus:bg-transparent")} value={email} readOnly />
            </Line>
            <Line th={CARD.school} en={CARD.schoolEn} error={err("school")} className="col-span-2">
              <input className={field} maxLength={120} autoComplete="organization" placeholder={CARD.schoolPlaceholder} aria-invalid={Boolean(err("school"))} {...form.register("school")} />
            </Line>
          </div>
        </div>

        <footer className="relative flex items-center justify-between gap-2 border-t-2 border-dashed border-white px-4 py-2 text-[11px] text-[#2F5B8F] sm:px-6">
          <span>{CARD.notOfficial}</span>
          <span aria-hidden="true">⭐ 💛 ⭐</span>
        </footer>
      </div>

      <fieldset className="flex flex-wrap items-center justify-center gap-2">
        <legend className="sr-only">{CARD.color}</legend>
        <span className="text-[13px] text-ink-2">{CARD.color}</span>
        {Object.entries(AVATAR_COLORS).map(([value, { tone }]) => (
          <label key={value} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold", tone, color === value && "ring-2 ring-brand")}>
            <input type="radio" value={value} className="accent-brand" {...form.register("color")} />
            {AVATAR[value as keyof typeof AVATAR]}
          </label>
        ))}
      </fieldset>

      <button
        type="submit"
        disabled={mutation.isPending || uploading}
        className="flex h-12 w-full max-w-sm cursor-pointer items-center justify-center rounded-2xl bg-[#12172E] text-[15px] font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#1D2445] active:scale-[0.98] disabled:opacity-60"
      >
        {CARD.submit}
      </button>
      <p className="text-center text-[12px] text-ink-2">{CARD.private}</p>
    </form>
  );
}

import { useMemo, type CSSProperties } from "react";
import { CARD_COLORS, type CardColor } from "@/lib/card-colors";
import { CARD } from "@/lib/th";

export type CardDetails = {
  user_id: string;
  birth_date: string;
  gender: string;
  phone: string;
  school: string;
  email: string | null;
  card_color: string;
};

function Chip() {
  return (
    <svg viewBox="0 0 64 48" className="h-11 w-14" aria-hidden="true">
      <defs>
        <linearGradient id="member-chip-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F4DB8E" />
          <stop offset="0.5" stopColor="#D8AE4A" />
          <stop offset="1" stopColor="#F1D27A" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="61" height="45" rx="9" fill="url(#member-chip-gold)" stroke="#B88A2A" strokeWidth="2" />
      <path d="M1.5 16h18c4 0 6 3 6 8s-2 8-6 8h-18M62.5 16h-18c-4 0-6 3-6 8s2 8 6 8h18M25.5 1.5v14M38.5 1.5v14M25.5 32.5v14M38.5 32.5v14" fill="none" stroke="#B88A2A" strokeWidth="1.6" />
    </svg>
  );
}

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

function Silhouette() {
  return (
    <svg viewBox="0 0 100 125" className="absolute inset-0 size-full" aria-hidden="true">
      <rect width="100" height="125" fill="var(--c-tint)" />
      <circle cx="50" cy="48" r="20" fill="var(--c)" opacity="0.35" />
      <path d="M12 125c0-24 17-40 38-40s38 16 38 40z" fill="var(--c)" opacity="0.35" />
    </svg>
  );
}

function FieldPill({
  en,
  th,
  value,
  className = "",
  uppercase = false,
}: {
  en: string;
  th: string;
  value: string;
  className?: string;
  uppercase?: boolean;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
      <span className="truncate whitespace-nowrap pl-3 text-[10px] font-extrabold tracking-[0.14em] text-[var(--c-ink)]">
        {en} <span className="font-semibold tracking-normal opacity-60">{th}</span>
      </span>
      <div
        className={`flex h-10 w-full min-w-0 items-center truncate rounded-full bg-[var(--c-tint)] px-4 text-[15px] font-semibold text-[var(--c-ink)] ${
          uppercase ? "uppercase" : ""
        }`}
      >
        <span className="truncate">{value || "-"}</span>
      </div>
    </div>
  );
}

/** บัตรสมาชิกแนวนอนของเพื่อนร่วมทีม (สไตล์เดียวกับการ์ดโปรไฟล์ — ดูอย่างเดียว) */
export function MemberCard({ name, card, photoUrl }: { name: string; card: CardDetails; photoUrl?: string }) {
  const color = CARD_COLORS[card.card_color as CardColor] ?? CARD_COLORS.green;
  const vars = {
    "--c": color.main,
    "--c-tint": color.tint,
    "--c-ink": color.ink,
  } as CSSProperties;

  const year = Number(card.birth_date?.slice(0, 4) ?? 0);
  const birth = card.birth_date
    ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(card.birth_date),
      )
    : "-";
  const gender = CARD.genders[card.gender as keyof typeof CARD.genders] ?? card.gender ?? "-";

  return (
    <div
      style={vars}
      className="relative w-full overflow-hidden rounded-[30px] border-[3px] border-[var(--c)] bg-[#FBF8EC] text-[var(--c-ink)] shadow-[0_24px_56px_-24px_rgba(30,35,20,0.4)]"
    >
      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-4 p-5 [grid-template-areas:'title_photo'_'fields_fields'] sm:grid-cols-[168px_1fr] sm:items-center sm:gap-x-6 sm:gap-y-3 sm:p-6 sm:[grid-template-areas:'title_fields'_'photo_fields']">
        {/* หัวบัตร + ชิป */}
        <div className="flex flex-col gap-2.5 [grid-area:title] sm:items-start">
          <div className="leading-none">
            <p className="text-[40px] font-black tracking-tight text-[var(--c)] sm:text-[42px]">{CARD.brand}</p>
            <p className="mt-0.5 text-[17px] font-extrabold tracking-wide text-[var(--c)]">{CARD.kind}</p>
          </div>
          <Chip />
        </div>

        {/* ข้อมูลบนบัตร */}
        <div className="grid min-w-0 grid-cols-2 gap-x-2.5 gap-y-2.5 [grid-area:fields]">
          <FieldPill en={CARD.nameEn} th={CARD.name} value={name} uppercase className="col-span-2" />
          <FieldPill
            en={CARD.birthEn}
            th={year > 1899 ? CARD.buddhistYear(year + 543) : CARD.birth}
            value={birth}
            className="col-span-2 min-[430px]:col-span-1"
          />
          <FieldPill en={CARD.genderEn} th={CARD.gender} value={gender} className="col-span-2 min-[430px]:col-span-1" />
          <FieldPill en={CARD.phoneEn} th={CARD.phone} value={card.phone} className="col-span-2 sm:col-span-1" />
          <FieldPill en={CARD.schoolEn} th={CARD.school} value={card.school} className="col-span-2 sm:col-span-1" />
          <FieldPill en={CARD.emailEn} th={CARD.email} value={card.email ?? "-"} className="col-span-2" />
        </div>

        {/* รูป 4:5 */}
        <div className="flex flex-col items-center [grid-area:photo] sm:items-start">
          <div className="relative block h-[130px] w-[104px] overflow-hidden rounded-2xl border-[3px] border-[var(--c)] min-[400px]:h-[146px] min-[400px]:w-[116px] sm:h-[172px] sm:w-[140px]">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- ลิงก์ชั่วคราวจาก Storage
              <img src={photoUrl} alt={name} className="absolute inset-0 size-full object-cover" />
            ) : (
              <Silhouette />
            )}
          </div>
        </div>
      </div>

      {/* แถบล่าง */}
      <div className="flex items-center justify-between gap-3 bg-[var(--c)] px-5 py-3 text-[var(--c-tint)] sm:px-6">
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
          <Barcode seed={card.user_id} />
          <span className="text-[10px] font-bold tracking-[0.2em]">{CARD.team}</span>
        </div>
      </div>
    </div>
  );
}

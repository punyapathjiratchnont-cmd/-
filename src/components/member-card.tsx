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

/** บัตรสมาชิกของคนในทีม (ดูอย่างเดียว) */
export function MemberCard({ name, card, photoUrl }: { name: string; card: CardDetails; photoUrl?: string }) {
  const color = CARD_COLORS[card.card_color as CardColor] ?? CARD_COLORS.green;
  const birth = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(card.birth_date));
  const rows = [
    [CARD.nameEn, name],
    [CARD.birthEn, birth],
    [CARD.genderEn, CARD.genders[card.gender as keyof typeof CARD.genders] ?? card.gender],
    [CARD.phoneEn, card.phone],
    [CARD.schoolEn, card.school],
    [CARD.emailEn, card.email ?? "-"],
  ];
  return (
    <div className="overflow-hidden rounded-2xl border-2 bg-[#FBF8EC]" style={{ borderColor: color.main, color: color.ink }}>
      <div className="flex items-start gap-3 p-4">
        <dl className="flex min-w-0 flex-1 flex-col gap-1.5">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[10px] font-extrabold tracking-[0.14em] opacity-70">{label}</dt>
              <dd className="break-words text-[14px] font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- ลิงก์ชั่วคราวจาก Storage
          <img src={photoUrl} alt={name} className="h-[120px] w-[96px] shrink-0 rounded-xl border-2 object-cover" style={{ borderColor: color.main }} />
        ) : null}
      </div>
      <p className="px-4 py-2 text-[11px] font-extrabold tracking-[0.16em] text-white" style={{ background: color.main }}>
        {CARD.brand} {CARD.kind}
      </p>
    </div>
  );
}

import { CARD_COLORS, type CardColor } from "@/lib/card-colors";
import type { TodoMember } from "@/lib/todo";
import { FORMER } from "@/lib/th";
import { cn } from "@/lib/utils";

/** รูปโปรไฟล์วงกลมของสมาชิก (ไม่มีรูป = อักษรตัวแรกของชื่อ) ขอบเป็นสีบัตร */
export function Avatar({ member, className }: { member?: TodoMember; className?: string }) {
  const name = member?.name ?? FORMER;
  return (
    <span
      title={name}
      className={cn("flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-subtle text-xs font-bold text-ink-2", className)}
      style={{ borderColor: CARD_COLORS[member?.color as CardColor]?.main ?? "var(--line)" }}
    >
      {member?.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={member.photoUrl} alt={name} className="size-full object-cover" />
      ) : (
        <>
          <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
          <span className="sr-only">{name}</span>
        </>
      )}
    </span>
  );
}

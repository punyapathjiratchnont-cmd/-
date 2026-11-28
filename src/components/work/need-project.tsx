import Link from "next/link";
import { TEXT } from "@/lib/th";

/** ยังไม่มีทีมหรือโปรเจกต์ → พาไปสร้างก่อน */
export function NeedProject() {
  return (
    <p className="text-[15px]">
      {TEXT.noProject} <Link href="/teams" className="font-semibold text-brand underline">{TEXT.goCreateProject}</Link>{TEXT.beforeAdding}
    </p>
  );
}

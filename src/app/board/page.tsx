import { redirect } from "next/navigation";

/** รวมหน้าอัปเดตงานเข้ากับ "ภาพรวมทีม" (/team) แล้ว */
export default function BoardRedirectPage() {
  redirect("/team");
}

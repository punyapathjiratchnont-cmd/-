import { redirect } from "next/navigation";

/** ไม่มีหน้าแรกแยก: คนที่ล็อกอินแล้ว proxy พาไป /stats ส่วนคนที่ยังไม่ล็อกอินไปหน้าเข้าสู่ระบบ */
export default function Page() {
  redirect("/login");
}

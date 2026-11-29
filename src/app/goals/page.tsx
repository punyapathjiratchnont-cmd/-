import { redirect } from "next/navigation";

/** รวมระบบเป้าหมายและโปรเจกต์ไว้ในแท็กของหน้า To-do list (/todo) แล้ว */
export default function GoalsRedirectPage() {
  redirect("/todo");
}

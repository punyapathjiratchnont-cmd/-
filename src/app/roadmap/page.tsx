import { redirect } from "next/navigation";

/** รวมไทม์ไลน์แบบเรียบง่ายไว้ในส่วน "แผนงาน" ของแต่ละโปรเจกต์ในหน้า To-do แล้ว */
export default function RoadmapRedirectPage() {
  redirect("/todo");
}

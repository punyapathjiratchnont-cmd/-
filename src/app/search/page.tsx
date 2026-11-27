import { SearchView } from "@/components/work/search-view";
import { NeedProject, WorkShell } from "@/components/work/work-shell";
import { todayKey } from "@/lib/work";
import { loadWork } from "@/lib/work-data";

export const metadata = { title: "ค้นหา | Calender" };

export default function SearchPage() {
  return (
    <WorkShell title="ค้นหา" subtitle="ชื่องาน รายละเอียด ชื่อคน และป้ายกำกับ">
      <Search />
    </WorkShell>
  );
}

async function Search() {
  const { user, projects, members, tasks, names, colors, progress } = await loadWork("/search");
  if (!projects.length) return <NeedProject />;
  const people = [...new Map(members.map((m) => [m.user_id, m.name]))].map(([id, name]) => ({ id, name }));
  return <SearchView tasks={tasks} people={people} me={user.id} names={names} colors={colors} progress={progress} today={todayKey()} />;
}

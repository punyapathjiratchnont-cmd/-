"use server";

// เป้าหมาย/โปรเจกต์: ตรวจข้อมูลด้วย Zod สิทธิ์และกติกา (วนลูป ความลึก ข้ามทีม) บังคับในฐานข้อมูล
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { parseForm } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { teamWrite } from "@/lib/team-write";
import { ERR } from "@/lib/th";

const now = (done: boolean) => (done ? new Date().toISOString() : null);

export async function createGoal(_prev: FormState, form: FormData) {
  return teamWrite("planGoalCreate", form, (db, d) =>
    db
      .from("goals")
      .insert({ id: d.id, team_id: d.teamId, parent_id: d.parentId, name: d.name, description: d.description, owner_id: d.ownerId, target_date: d.targetDate, status: d.status, health_override: d.health })
      .select("id"),
  );
}
export async function saveGoal(_prev: FormState, form: FormData) {
  return teamWrite("planGoalSave", form, (db, d) =>
    db
      .from("goals")
      .update({ parent_id: d.parentId, name: d.name, description: d.description, owner_id: d.ownerId, target_date: d.targetDate, status: d.status, health_override: d.health })
      .eq("id", d.id)
      .select("id"),
  );
}
export async function archiveGoal(_prev: FormState, form: FormData) {
  return teamWrite("planArchive", form, (db, d) => db.from("goals").update({ archived: d.archived }).eq("id", d.id).select("id"));
}

export async function createProject(_prev: FormState, form: FormData) {
  return teamWrite("planProjectCreate", form, (db, d) =>
    db
      .from("projects")
      .insert({ id: d.id, team_id: d.teamId, goal_id: d.goalId, name: d.name, description: d.description, owner_id: d.ownerId, target_date: d.targetDate, status: d.status, health_override: d.health, update_every_days: d.every })
      .select("id"),
  );
}
export async function saveProject(_prev: FormState, form: FormData) {
  return teamWrite("planProjectSave", form, (db, d) =>
    db
      .from("projects")
      .update({ goal_id: d.goalId, name: d.name, description: d.description, owner_id: d.ownerId, target_date: d.targetDate, status: d.status, health_override: d.health, update_every_days: d.every })
      .eq("id", d.id)
      .select("id"),
  );
}
export async function archiveProject(_prev: FormState, form: FormData) {
  return teamWrite("planArchive", form, (db, d) => db.from("projects").update({ archived: d.archived }).eq("id", d.id).select("id"));
}

export async function addProjectTask(_prev: FormState, form: FormData) {
  return teamWrite("planTaskAdd", form, async (db, d) => {
    // ไม่ระบุคนทำ = เข้ากองกลาง ใครก็หยิบได้ (สถานะตรวจที่ฐานข้อมูล)
    const { data, error } = await db.rpc("create_task", { p_project_id: d.projectId, p_title: d.title, p_owner_id: null, p_due_date: d.due });
    return { data: data ? [data] : null, error };
  });
}
/** ไม่ระบุโปรเจกต์ = งานโดดๆ (อยู่ในโปรเจกต์ซ่อนของทีม) */
export async function moveTask(_prev: FormState, form: FormData) {
  return teamWrite("planTaskMove", form, async (db, d) => {
    let target = d.projectId;
    if (!target) {
      const task = await db.from("tasks").select("projects!inner(team_id)").eq("id", d.id).maybeSingle();
      const teamId = (task.data?.projects as unknown as { team_id: string } | null)?.team_id;
      const inbox = teamId ? await db.from("projects").select("id").eq("team_id", teamId).eq("is_inbox", true).maybeSingle() : null;
      target = (inbox?.data?.id as string | undefined) ?? null;
      if (!target) return { data: null, error: task.error ?? { message: "no inbox" } };
    }
    return db.from("tasks").update({ project_id: target }).eq("id", d.id).select("id");
  });
}
export async function updateTaskDates(_prev: FormState, form: FormData) {
  return teamWrite("planTaskDates", form, (db, d) =>
    db.from("tasks").update({ due_date: d.dueDate, deadline: d.deadline }).eq("id", d.id).select("id"),
  );
}
export async function setTaskMilestone(_prev: FormState, form: FormData) {
  return teamWrite("planTaskMilestone", form, (db, d) => db.from("tasks").update({ milestone_id: d.milestoneId }).eq("id", d.id).select("id"));
}
export async function setTaskBlocked(_prev: FormState, form: FormData) {
  return teamWrite("planTaskBlocked", form, (db, d) => db.from("tasks").update({ is_blocked: d.blocked }).eq("id", d.id).select("id"));
}

export async function addMilestone(_prev: FormState, form: FormData) {
  return teamWrite("planMilestoneAdd", form, (db, d) => db.from("project_milestones").insert({ id: d.id, project_id: d.projectId, name: d.name, due_date: d.due }).select("id"));
}
export async function setMilestoneDone(_prev: FormState, form: FormData) {
  return teamWrite("pointDone", form, (db, d) => db.from("project_milestones").update({ done_at: now(d.done) }).eq("id", d.id).select("id"));
}
export async function deleteMilestone(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("project_milestones").delete().eq("id", d.id).select("id"));
}
export async function convertMilestoneToProject(_prev: FormState, form: FormData) {
  return teamWrite("planMilestoneConvert", form, async (db, d, me) => {
    const ms = await db.from("project_milestones").select("id, project_id, name, due_date").eq("id", d.id).maybeSingle();
    if (ms.error || !ms.data) return { data: null, error: ms.error };
    const parent = await db.from("projects").select("team_id, goal_id").eq("id", ms.data.project_id).maybeSingle();
    if (parent.error || !parent.data) return { data: null, error: parent.error };
    const created = await db
      .from("projects")
      .insert({
        id: d.newProjectId,
        team_id: parent.data.team_id,
        goal_id: parent.data.goal_id,
        name: String(ms.data.name).slice(0, 80),
        owner_id: me,
        target_date: ms.data.due_date,
        status: "planning",
      })
      .select("id");
    if (created.error) return created;
    await db.from("tasks").update({ project_id: d.newProjectId, milestone_id: null }).eq("milestone_id", d.id);
    await db.from("project_milestones").delete().eq("id", d.id);
    return created;
  });
}

export async function addProjectUpdate(_prev: FormState, form: FormData) {
  return teamWrite("planUpdateAdd", form, async (db, d) => {
    const first = await db
      .from("project_updates")
      .insert({ id: d.id, project_id: d.projectId, body: d.body, health: d.health, target_type: "project", target_id: d.projectId })
      .select("id");
    // Fallback หากยังไม่ได้รัน SQL เพิ่มคอลัมน์ health
    if (first.error && ["PGRST204", "42703"].includes(first.error.code ?? "")) {
      return db.from("project_updates").insert({ id: d.id, project_id: d.projectId, body: d.body }).select("id");
    }
    return first;
  });
}
export async function editProjectUpdate(_prev: FormState, form: FormData) {
  return teamWrite("planUpdateEdit", form, (db, d) =>
    db.from("project_updates").update({ body: d.body, health: d.health }).eq("id", d.id).select("id"),
  );
}
export async function deleteProjectUpdate(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("project_updates").delete().eq("id", d.id).select("id"));
}
export async function addUpdateComment(_prev: FormState, form: FormData) {
  return teamWrite("comment", form, (db, d) => db.from("project_update_comments").insert({ update_id: d.id, body: d.body }).select("id"));
}

export async function addDependency(_prev: FormState, form: FormData) {
  return teamWrite("planDepAdd", form, (db, d) =>
    db.from("todo_dependencies").insert({ id: d.id, team_id: d.teamId, blocker_id: d.blockerId, blocked_id: d.blockedId }).select("id"),
  );
}
export async function removeDependency(_prev: FormState, form: FormData) {
  return teamWrite("planDepRemove", form, (db, d) => db.from("todo_dependencies").delete().eq("id", d.id).select("id"));
}
export async function createSavedView(_prev: FormState, form: FormData) {
  return teamWrite("savedViewCreate", form, (db, d) =>
    db.from("saved_views").insert({ team_id: d.teamId, name: d.name, filters: d.filters, shared: d.shared }).select("id"),
  );
}
export async function deleteSavedView(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("saved_views").delete().eq("id", d.id).select("id"));
}

/** คอมเมนต์ในโปรเจกต์/เป้าหมาย: "@ชื่อ" ของคนในทีมกลายเป็นการพูดถึง (ฐานข้อมูลกรองคนนอกทีมอีกชั้น) */
export async function addPlanComment(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = parseForm("planComment", form);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const db = await createClient();
  const d = parsed.data;
  const { data: people } = await db.from("team_members").select("user_id, profiles(display_name)").eq("team_id", d.teamId);
  const mentions = ((people ?? []) as unknown as { user_id: string; profiles: { display_name: string } | null }[])
    .filter((p) => p.user_id !== user.id && p.profiles && d.body.includes(`@${p.profiles.display_name}`))
    .map((p) => p.user_id);
  const { error } = await db.from("plan_comments").insert({ team_id: d.teamId, entity: d.entity, entity_id: d.entityId, body: d.body, mentions });
  if (error) {
    console.error("[plan-comment]", error.code, error.message);
    return { error: /[ก-๙]/.test(error.message) ? error.message : ERR.generic };
  }
  return {};
}

export async function setPlanWatch(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = parseForm("planWatch", form);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  const { error } = await (await createClient()).rpc("set_plan_watch", { p_entity: parsed.data.entity, p_id: parsed.data.entityId, p_watch: parsed.data.watching });
  return error ? { error: /[ก-๙]/.test(error.message) ? error.message : ERR.generic } : {};
}

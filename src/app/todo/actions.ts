"use server";

import type { FormState } from "@/app/actions";
import { teamWrite } from "@/lib/team-write";

const now = (done: boolean) => (done ? new Date().toISOString() : null);

export async function createTodo(_prev: FormState, form: FormData) {
  return teamWrite("createTodo", form, async (db, d) => {
    const { data, error } = await db.rpc("create_todo", {
      p_id: d.id,
      p_team_id: d.teamId,
      p_title: d.title,
      p_details: d.details,
      p_tag: d.tag,
      p_due: d.due,
      p_deadline: d.deadline,
      p_priority: d.priority,
      p_labels: d.labels,
      p_assignees: d.assignees,
      p_items: d.items,
    });
    return { data: data ? [data] : null, error };
  });
}
export async function updateTodo(_prev: FormState, form: FormData) {
  return teamWrite("updateTodo", form, (db, d) =>
    db
      .from("team_todos")
      .update({ title: d.title, details: d.details, tag: d.tag || null, due_date: d.due, deadline: d.deadline, priority: d.priority, labels: d.labels })
      .eq("id", d.id)
      .select("id"),
  );
}
export async function addComment(_prev: FormState, form: FormData) {
  return teamWrite("comment", form, (db, d) => db.from("todo_comments").insert({ todo_id: d.id, body: d.body }).select("id"));
}
export async function deleteComment(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("todo_comments").delete().eq("id", d.id).select("id"));
}
export async function setTodoDone(_prev: FormState, form: FormData) {
  return teamWrite("pointDone", form, (db, d) => db.from("team_todos").update({ done_at: now(d.done) }).eq("id", d.id).select("id"));
}
export async function deleteTodo(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("team_todos").delete().eq("id", d.id).select("id"));
}

export async function addItem(_prev: FormState, form: FormData) {
  return teamWrite("addItem", form, (db, d) => db.from("todo_items").insert({ todo_id: d.id, title: d.title }).select("id"));
}
export async function setItemDone(_prev: FormState, form: FormData) {
  return teamWrite("pointDone", form, (db, d) => db.from("todo_items").update({ done_at: now(d.done) }).eq("id", d.id).select("id"));
}
export async function deleteItem(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("todo_items").delete().eq("id", d.id).select("id"));
}

export async function claimTodo(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d, me) => db.from("todo_assignees").insert({ todo_id: d.id, user_id: me }).select("todo_id"));
}
export async function addAssignee(_prev: FormState, form: FormData) {
  return teamWrite("assignee", form, (db, d) => db.from("todo_assignees").insert({ todo_id: d.id, user_id: d.userId }).select("todo_id"));
}
export async function removeAssignee(_prev: FormState, form: FormData) {
  return teamWrite("assignee", form, (db, d) => db.from("todo_assignees").delete().eq("todo_id", d.id).eq("user_id", d.userId).select("todo_id"));
}

// To-do ใช้ตาราง tasks: คัดลอกงานเดิม, โปรเจกต์ inbox, เก็บถาวรโปรเจกต์แล้วงานกลายเป็นงานโดดๆ, ย้ายงาน
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const out = uid(3);
let db, as, rows, team, inbox, project, other;

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  [{ id: other }] = await rows(out, "select public.create_team('B') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
  [{ id: inbox }] = await rows(amy, "select id from public.projects where team_id = $1 and is_inbox", [team]);
  [{ id: project }] = await rows(amy, "insert into public.projects (team_id, name) values ($1, 'growa') returning id", [team]);
});
after(() => db.close());

test("ทีมใหม่มีโปรเจกต์ inbox อันเดียว และเก็บถาวรไม่ได้", async () => {
  assert.equal((await rows(amy, "select count(*)::int as n from public.projects where team_id = $1 and is_inbox", [team]))[0].n, 1);
  await assert.rejects(as(amy, "update public.projects set archived = true where id = $1", [inbox]));
});

test("คัดลอกงาน To-do เดิม: id เดิม ผู้รับคนแรก = เจ้าของ คนอื่น = ผู้ช่วย แท็กกลายเป็นโปรเจกต์ ไม่มีแจ้งเตือนย้อนหลัง", async () => {
  const mk = async (title, tag, assignees, done = false) => {
    const [{ id }] = await rows(amy, "select public.create_todo(gen_random_uuid(), $1, $2, 'รายละเอียด', $3, current_date, null, 2::smallint, '{}', $4::uuid[], array['ย่อย']) as id", [team, title, tag, assignees]);
    if (done) await as(amy, "update public.team_todos set done_at = now() where id = $1", [id]);
    return id;
  };
  const a = await mk("งานโปรเจกต์", "growa", [amy, ann]);
  const b = await mk("งานกลาง", "", []);
  const c = await mk("เสร็จแล้ว", "อื่นๆ", [ann], true);
  await as(ann, "insert into public.todo_comments (todo_id, body) values ($1, '@amy ดูด้วย')", [a]);
  const before = (await db.query("select count(*)::int as n from public.notifications")).rows[0].n;

  await db.exec(await readFile(new URL("../migrations/20261201000000_todo_on_tasks.sql", import.meta.url), "utf8"));

  const got = await rows(amy, "select id, project_id, status, owner_id, priority, labels, description from public.tasks order by title");
  const byId = Object.fromEntries(got.map((t) => [t.id, t]));
  assert.deepEqual([byId[a].project_id, byId[a].status, byId[a].owner_id, byId[a].priority], [project, "todo", amy, 1]);
  assert.equal(byId[a].description, "รายละเอียด");
  assert.deepEqual([byId[b].project_id, byId[b].status, byId[b].owner_id], [inbox, "pool", null]);
  assert.deepEqual([byId[c].project_id, byId[c].status, byId[c].labels], [inbox, "done", ["อื่นๆ"]]);
  assert.deepEqual(await rows(amy, "select user_id, role from public.task_participants where task_id = $1", [a]), [{ user_id: ann, role: "helper" }]);
  assert.equal((await rows(amy, "select count(*)::int as n from public.checklist_items where task_id = $1", [a]))[0].n, 1);
  assert.equal((await rows(amy, "select count(*)::int as n from public.comments where task_id = $1", [a]))[0].n, 1);
  assert.equal((await db.query("select count(*)::int as n from public.notifications")).rows[0].n, before);

  // รันซ้ำได้ ไม่ซ้ำข้อมูล
  await db.exec(await readFile(new URL("../migrations/20261201000000_todo_on_tasks.sql", import.meta.url), "utf8"));
  assert.equal((await rows(amy, "select count(*)::int as n from public.tasks"))[0].n, got.length);
  // ทีมอื่นไม่เห็น
  assert.deepEqual(await rows(out, "select id from public.tasks"), []);
});

test("ย้ายงานข้ามโปรเจกต์ในทีมได้ ข้ามทีมไม่ได้ และลงประวัติ", async () => {
  const [{ id }] = await rows(amy, "select public.create_task($1, 'ย้ายฉัน', $2) as id", [inbox, amy]);
  await as(amy, "update public.tasks set project_id = $2 where id = $1", [id, project]);
  assert.equal((await rows(amy, "select project_id from public.tasks where id = $1", [id]))[0].project_id, project);
  assert.equal((await rows(amy, "select count(*)::int as n from public.task_events where task_id = $1 and type = 'project'", [id]))[0].n, 1);
  const [{ id: foreign }] = await rows(out, "select id from public.projects where team_id = $1 and is_inbox", [other]);
  await assert.rejects(as(amy, "update public.tasks set project_id = $2 where id = $1", [id, foreign]));
});

test("เก็บถาวรโปรเจกต์: งานข้างในไม่หาย กลายเป็นงานโดดๆ", async () => {
  const [{ id }] = await rows(amy, "select public.create_task($1, 'ในโปรเจกต์', $2) as id", [project, amy]);
  await as(amy, "update public.projects set archived = true where id = $1", [project]);
  assert.equal((await rows(amy, "select project_id from public.tasks where id = $1", [id]))[0].project_id, inbox);
});

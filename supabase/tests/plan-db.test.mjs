// ฐานข้อมูลเป้าหมาย/โปรเจกต์: กันวนลูป จำกัดความลึก ย้ายงาน สิทธิ์ และประวัติ
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const out = uid(3);
let db, as, rows, affected, team, otherTeam;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  [{ id: otherTeam }] = await rows(out, "select public.create_team('B') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
});
after(() => db.close());

const goal = async (parent = null, user = amy, teamId = team) =>
  (await rows(user, "insert into public.goals (team_id, parent_id, name) values ($1, $2, 'g') returning id", [teamId, parent]))[0].id;
const project = async (goalId, user = amy) =>
  (await rows(user, "insert into public.projects (team_id, name, goal_id) values ($1, 'p', $2) returning id", [team, goalId]))[0].id;
const move = (user, id, parent) => as(user, "update public.goals set parent_id = $2 where id = $1", [id, parent]);

test("ซ้อนได้ 4 ชั้น ชั้นที่ 5 และการวนลูปถูกปฏิเสธ", async () => {
  const a = await goal();
  const b = await goal(a);
  const c = await goal(b);
  const d = await goal(c);
  await assert.rejects(goal(d), /ไม่เกิน 4 ชั้น/);
  await assert.rejects(move(amy, a, c), /วนลูป/);
  await assert.rejects(move(amy, a, a), /วนลูป/);
  const x = await goal();
  await goal(x);
  await assert.rejects(move(amy, x, c), /ไม่เกิน 4 ชั้น/);
  await move(amy, x, b);
});

test("ข้ามทีมไม่ได้ และคนนอกไม่เห็น", async () => {
  const mine = await goal();
  const theirs = await goal(null, out, otherTeam);
  await assert.rejects(move(amy, mine, theirs), /ทีม/);
  await assert.rejects(project(theirs), /ทีม/);
  assert.equal((await rows(out, "select * from public.goals where team_id = $1", [team])).length, 0);
  await assert.rejects(goal(null, out, team), /row-level security/);
});

test("เพื่อนร่วมทีมสร้าง ย้ายงานข้ามโปรเจกต์ และมีประวัติ", async () => {
  const g = await goal();
  const p1 = await project(g);
  const p2 = await project(null, ann);
  const [{ id }] = await rows(ann, "insert into public.team_todos (team_id, title, central, project_id) values ($1, 't', true, $2) returning id", [team, p1]);
  assert.equal(await affected(amy, "update public.team_todos set project_id = $2, is_blocked = true where id = $1", [id, p2]), 1);
  const log = await rows(amy, "select action, actor_id, changes from public.plan_events where entity_id = $1 order by created_at", [id]);
  assert.deepEqual(log.map((l) => l.action), ["created", "updated"]);
  assert.equal(log[1].actor_id, amy);
  assert.equal(log[1].changes.project_id, p2);
  await assert.rejects(as(amy, "delete from public.plan_events"), /permission denied/);
  await assert.rejects(as(amy, "delete from public.projects where id = $1", [p1]), /permission denied/);
});

test("หลักไมล์ อัปเดต และคอมเมนต์ คนนอกแตะไม่ได้ และลบทีมได้", async () => {
  const p = await project(null);
  await as(amy, "insert into public.project_milestones (project_id, name) values ($1, 'm')", [p]);
  const [{ id }] = await rows(ann, "insert into public.project_updates (project_id, body) values ($1, 'คืบหน้า') returning id", [p]);
  await as(amy, "insert into public.project_update_comments (update_id, body) values ($1, 'ดี')", [id]);
  assert.equal((await rows(out, "select * from public.project_updates")).length, 0);
  await assert.rejects(as(out, "insert into public.project_milestones (project_id, name) values ($1, 'x')", [p]), /row-level security/);
  await db.query("delete from public.teams where id = $1", [team]);
});

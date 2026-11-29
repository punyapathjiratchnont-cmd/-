// ทุกเหตุการณ์เขียนลง notifications: To-do มอบงาน/งานกลาง, ปฏิทิน, เตือนเจ้าของโปรเจกต์ และการรวมเรื่องเดียวกัน
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
let db, as, rows, team;

const inbox = async (user, type) => (await db.query("select ref_id, count, url from public.notifications where user_id = $1 and type = $2 order by created_at", [user, type])).rows;
const todo = (by, people) =>
  rows(by, "select public.create_todo(gen_random_uuid(), $1, 'งาน', '', '', null, null, 4::smallint, '{}', $2::uuid[], '{}') as id", [team, people]);

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
});
after(() => db.close());

test("To-do: ถูกมอบงานและงานกลางใหม่เขียนแจ้งเตือน แยกรายงาน ไม่แจ้งตัวเอง", async () => {
  const [{ id: a }] = await todo(amy, [ann]);
  const [{ id: b }] = await todo(amy, [ann]);
  assert.deepEqual((await inbox(ann, "assigned")).map((n) => n.ref_id), [a, b]); // คนละงาน ไม่รวมกัน
  await todo(ann, [ann]);
  assert.equal((await inbox(ann, "assigned")).length, 2);
  const [{ id: c }] = await todo(amy, []);
  assert.deepEqual((await inbox(ann, "central")).map((n) => n.ref_id), [c]);
  assert.deepEqual(await inbox(amy, "central"), []);
});

test("ปฏิทิน: เพิ่มกำหนดการแจ้งเพื่อน / เรื่องเดียวกันที่เกิดใกล้กันรวมเป็นแถวเดียว", async () => {
  const [{ id: goal }] = await rows(amy, "insert into public.team_goals (team_id, name) values ($1, 'G') returning id", [team]);
  await as(amy, "insert into public.checkpoints (goal_id, title, due_date) values ($1, 'ประชุม', current_date + 3)", [goal]);
  assert.equal((await inbox(ann, "calendar")).length, 1);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [amy]);
  await db.query("select private.notify_ref($1, 'calendar', $2, 'x', '/my')", [ann, goal]);
  await db.query("select private.notify_ref($1, 'calendar', $2, 'y', '/my')", [ann, goal]);
  const merged = (await inbox(ann, "calendar")).filter((n) => n.ref_id === goal);
  assert.deepEqual(merged.map((n) => n.count), [2]);
});

test("เตือนเจ้าของโปรเจกต์ให้อัปเดตตามรอบ ครั้งเดียวจนกว่าจะอัปเดต และกำหนดการวันนี้แจ้งครั้งเดียว", async () => {
  const [{ id: project }] = await rows(amy, "insert into public.projects (team_id, name, owner_id, status, update_every_days) values ($1, 'P', $2, 'doing', 7) returning id", [team, ann]);
  await db.query("update public.projects set created_at = now() - interval '8 days' where id = $1", [project]);
  await db.query("select private.run_plan_schedules()");
  await db.query("select private.run_plan_schedules()");
  assert.equal((await inbox(ann, "project_update")).length, 1);
  assert.equal((await inbox(ann, "project_update"))[0].url, `/goals/${project}`);

  const [{ id: goal }] = await rows(amy, "insert into public.team_goals (team_id, name) values ($1, 'T') returning id", [team]);
  await as(amy, "insert into public.checkpoints (goal_id, title, due_date) values ($1, 'วันนี้', (now() at time zone 'Asia/Bangkok')::date)", [goal]);
  await db.query("select private.run_plan_schedules()");
  await db.query("select private.run_plan_schedules()");
  assert.equal((await inbox(ann, "calendar_today")).length, 1);
  assert.equal((await inbox(amy, "calendar_today")).length, 1);
});

test("อีเมลสรุปรวมเรื่องสำคัญที่ไม่อ่านเกิน 24 ชม. (รวมขอเลื่อนและส่งตรวจ) ไม่รวมเรื่องทั่วไป", async () => {
  await db.query("update public.notifications set created_at = now() - interval '25 hours'");
  await db.query(
    "insert into public.notifications (user_id, type, body, url, created_at) values ($1, 'postpone_requested', 'ขอเลื่อน', '/tasks', now() - interval '25 hours'), ($1, 'review_requested', 'ส่งตรวจ', '/tasks', now() - interval '25 hours')",
    [ann],
  );
  const batch = (await db.query("select * from public.take_email_batch()")).rows;
  const bodies = batch.flatMap((b) => b.bodies);
  assert.ok(bodies.includes("ขอเลื่อน") && bodies.includes("ส่งตรวจ"));
  assert.ok(!bodies.some((b) => b.includes("กำหนดการ")));
});

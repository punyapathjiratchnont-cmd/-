// ตรวจงานหลายรอบ: เลขรอบในประวัติ ความคิดเห็นตอนอนุมัติ และเตือนผู้ตรวจครั้งเดียวเมื่อเกิน 48 ชม.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const alice = uid(1); // ผู้รับ
const amy = uid(2); // ผู้ตรวจ
let db, as, rows, project;

const status = (id, value) => as(alice, "select public.set_task_status($1, $2)", [id, value]);
const review = (id, approve, note = null) => as(amy, "select public.review_task($1, $2, $3)", [id, approve, note]);
const reminders = async () => (await db.query("select user_id, count from public.notifications where type = 'review_reminder'")).rows;
// เรื่องเดียวกันที่ยังไม่อ่านรวมเป็นแถวเดียว (count เพิ่ม)
const reminded = async () => (await reminders()).reduce((n, r) => n + r.count, 0);
const age = (id, hours) =>
  db.query("update public.task_events set created_at = now() - make_interval(hours => $2) where task_id = $1 and type = 'status' and to_value = 'review'", [id, hours]);

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [alice, "alice@example.com"],
    [amy, "amy@example.com"],
  ]));
  const [{ id: team }] = await rows(alice, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, amy]);
  [{ id: project }] = await rows(alice, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [team]);
});
after(() => db.close());

test("ขอแก้สองรอบแล้วอนุมัติ ประวัติบอกรอบที่ 1, 2, 3 และความคิดเห็นตอนอนุมัติเก็บไว้", async () => {
  const [{ id }] = await rows(alice, "select public.create_task($1, 'งาน', $2) as id", [project, alice]);
  await as(alice, "select public.set_reviewer($1, $2)", [id, amy]);
  for (const note of ["แก้หัว", "แก้ท้าย"]) {
    await status(id, "review");
    await review(id, false, note);
  }
  await status(id, "review");
  await review(id, true, "ดีมาก");
  const log = await rows(alice, "select type, to_value from public.task_events where task_id = $1 and type in ('changes_requested', 'approved') order by created_at", [id]);
  assert.deepEqual(log.map((e) => [e.type, e.to_value]), [["changes_requested", "1"], ["changes_requested", "2"], ["approved", "3"]]);
  assert.ok((await rows(alice, "select 1 from public.comments where task_id = $1 and body = 'ดีมาก'", [id])).length);
  assert.equal((await rows(alice, "select status from public.tasks where id = $1", [id]))[0].status, "done");
});

test("ผู้ตรวจไม่ตอบเกิน 48 ชม. ได้เตือนครั้งเดียว ส่งตรวจรอบใหม่เริ่มนับใหม่", async () => {
  const [{ id }] = await rows(alice, "select public.create_task($1, 'งานสอง', $2) as id", [project, alice]);
  await as(alice, "select public.set_reviewer($1, $2)", [id, amy]);
  await status(id, "review");
  await age(id, 47);
  await db.query("select private.remind_reviews()");
  assert.equal(await reminded(), 0);
  await age(id, 49);
  await db.query("select private.remind_reviews()");
  await db.query("select private.remind_reviews()");
  assert.deepEqual((await reminders()).map((r) => r.user_id), [amy]);

  await review(id, false, "แก้");
  await status(id, "review");
  await age(id, 49);
  await db.query("select private.remind_reviews()");
  assert.equal(await reminded(), 2);
});

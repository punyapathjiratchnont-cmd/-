// กติกางาน: ตอบรับ กองกลาง สถานะ ประวัติ และการแยกข้อมูลระหว่างทีม
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const alice = uid(1); // ผู้มอบ ทีม A
const amy = uid(2); // ผู้รับ ทีม A
const ann = uid(3); // สมาชิกอีกคน ทีม A
const bob = uid(4); // ทีม B

let db, as, rows, affected, teamA, project;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [alice, "alice@example.com"],
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [bob, "bob@example.com"],
  ]));
  teamA = (await rows(alice, "select public.create_team('A') as id"))[0].id;
  await rows(bob, "select public.create_team('B') as id");
  for (const id of [amy, ann]) await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [teamA, id]);
  project = (await rows(alice, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [teamA]))[0].id;
});
after(() => db.close());

const create = async (owner, extra = "") =>
  (await rows(alice, `select public.create_task($1, 'งาน', $2 ${extra}) as id`, [project, owner]))[0].id;
const task = async (id) => (await db.query("select *, due_date::text as due from public.tasks where id = $1", [id])).rows[0];
const status = (user, id, value) => as(user, "select public.set_task_status($1, $2)", [id, value]);
const respond = (user, id, action, reason = null, date = null) =>
  as(user, "select public.respond_task($1, $2, $3, $4)", [id, action, reason, date]);

test("สร้างงาน: ไม่มีเจ้าของ=กองกลาง ตัวเอง=ต้องทำ คนอื่น=รอตอบรับ", async () => {
  assert.equal((await task(await create(null))).status, "pool");
  assert.equal((await task(await create(alice))).status, "todo");
  const t = await task(await create(amy));
  assert.deepEqual([t.status, t.assigned_by], ["pending", alice]);
  await assert.rejects(create(bob), /ไม่ได้อยู่ในทีม/);
});

test("ตอบรับได้เฉพาะผู้รับ และเปลี่ยนสถานะ/เจ้าของตรง ๆ ไม่ได้", async () => {
  const id = await create(amy);
  for (const user of [alice, ann, bob]) await assert.rejects(respond(user, id, "accept"), /เฉพาะผู้รับ|ไม่พบงาน/);
  await assert.rejects(status(alice, id, "done"), /ต้องมีคนรับก่อน/);
  await assert.rejects(as(alice, "update public.tasks set status = 'todo' where id = $1", [id]), /permission denied/);
  await assert.rejects(as(alice, "update public.tasks set owner_id = $2 where id = $1", [id, alice]), /permission denied/);
  await respond(amy, id, "accept");
  assert.equal((await task(id)).status, "todo");
});

test("ปฏิเสธต้องมีเหตุผล แล้วงานเข้ากองกลาง", async () => {
  const id = await create(amy);
  await assert.rejects(respond(amy, id, "reject", "  "), /เหตุผล/);
  await respond(amy, id, "reject", "ติดงานอื่น");
  const t = await task(id);
  assert.deepEqual([t.owner_id, t.status, t.assigned_by], [null, "pool", alice]);
  const [event] = await rows(ann, "select note from public.task_events where task_id = $1 and type = 'rejected'", [id]);
  assert.equal(event.note, "ติดงานอื่น");
});

test("ขอเลื่อน: ต้องมีเหตุผล ผู้มอบเสนอวันอื่นได้ และยังรอตอบรับจนตกลงกัน", async () => {
  const id = await create(amy, ", '2030-01-01'");
  await assert.rejects(respond(amy, id, "postpone", null, "2030-02-01"), /เหตุผล/);
  await respond(amy, id, "postpone", "รอข้อมูล", "2030-02-01");
  await assert.rejects(as(amy, "select public.answer_postpone($1, true)", [id]), /เฉพาะผู้มอบ/);
  await assert.rejects(as(alice, "select public.answer_postpone($1, false)", [id]), /เสนอกลับ/);
  await as(alice, "select public.answer_postpone($1, false, '2030-01-15')", [id]);
  let t = await task(id);
  assert.deepEqual([t.status, t.due, t.proposed_due_date], ["pending", "2030-01-15", null]);
  await respond(amy, id, "postpone", "ยังไม่ทัน", "2030-01-20");
  await as(alice, "select public.answer_postpone($1, true)", [id]);
  t = await task(id);
  assert.deepEqual([t.status, t.due], ["todo", "2030-01-20"]);
});

test("กองกลาง: หยิบได้คนเดียว และตั้งเป็นกำลังทำไม่ได้", async () => {
  const id = await create(null);
  await assert.rejects(status(ann, id, "doing"), /ต้องมีคนรับก่อน/);
  await as(ann, "select public.claim_task($1)", [id]);
  await assert.rejects(as(amy, "select public.claim_task($1)", [id]), /มีคนหยิบไปแล้ว/);
  assert.equal((await task(id)).owner_id, ann);
});

test("สมาชิกคนอื่นเปลี่ยนสถานะได้และถูกบันทึก ประวัติแก้ลบไม่ได้", async () => {
  const id = await create(alice);
  await status(ann, id, "doing");
  const [event] = await rows(alice, "select actor_id from public.task_events where task_id = $1 and type = 'status'", [id]);
  assert.equal(event.actor_id, ann);
  for (const sql of ["delete from public.task_events", "update public.task_events set note = 'x'", "insert into public.task_events (task_id, type) values (gen_random_uuid(), 'x')"]) {
    await assert.rejects(as(alice, sql), /permission denied/);
  }
  await assert.rejects(status(alice, id, "review"), /สถานะไม่ถูกต้อง/);
});

test("งานทำซ้ำ: ติ๊กเสร็จแล้วเลื่อนไปรอบถัดไปในอนาคต", async () => {
  const id = await create(alice, ", '2030-01-04', null, 4::smallint, 'weekdays'"); // วันศุกร์
  await status(alice, id, "done");
  const t = await task(id);
  assert.deepEqual([t.status, t.due], ["todo", "2030-01-07"]);
});

test("ทีมอื่นมองไม่เห็นและแตะงานไม่ได้", async () => {
  const id = await create(alice);
  await as(alice, "insert into public.comments (task_id, author_id, body) values ($1, $2, 'hi')", [id, alice]);
  for (const table of ["tasks", "task_events", "comments"]) {
    assert.deepEqual(await rows(bob, `select * from public.${table}`), [], table);
  }
  assert.equal(await affected(bob, "update public.tasks set title = 'x' where id = $1", [id]), 0);
  await assert.rejects(status(bob, id, "done"), /ไม่พบงาน/);
  await assert.rejects(as(bob, "select public.claim_task($1)", [id]), /ไม่พบงาน/);
  await assert.rejects(as(bob, "insert into public.comments (task_id, author_id, body) values ($1, $2, 'x')", [id, bob]), /row-level security/);
  await assert.rejects(as(bob, "select public.create_task($1, 'x')", [project]), /ไม่มีสิทธิ์/);
});

test("ใครในทีมก็ลบและกู้คืนได้ มีประวัติ และงานที่ลบแล้วทำอะไรต่อไม่ได้", async () => {
  const id = await create(amy);
  await assert.rejects(as(ann, "delete from public.tasks where id = $1", [id]), /permission denied/);
  await assert.rejects(as(bob, "select public.delete_task($1)", [id]), /ไม่พบงาน/);
  await as(ann, "select public.delete_task($1)", [id]);
  assert.equal((await task(id)).deleted_by, ann);
  await assert.rejects(respond(amy, id, "accept"), /ไม่พบงาน/);
  assert.equal(await affected(alice, "update public.tasks set title = 'x' where id = $1", [id]), 0);
  await assert.rejects(as(bob, "select public.restore_task($1)", [id]), /ไม่พบงาน/);
  await as(alice, "select public.restore_task($1)", [id]);
  await respond(amy, id, "accept");
  const types = (await rows(alice, "select type from public.task_events where task_id = $1", [id])).map((r) => r.type);
  assert.ok(types.includes("deleted") && types.includes("restored"));
});

test("แก้เนื้อหาลงประวัติ ความสำคัญมีสองระดับ และย้อนสถานะได้", async () => {
  const id = await create(alice);
  await as(ann, "update public.tasks set title = 'ใหม่', priority = 1 where id = $1", [id]);
  const events = await rows(alice, "select type, actor_id from public.task_events where task_id = $1 and type in ('title','priority')", [id]);
  assert.deepEqual(events.map((e) => e.type).sort(), ["priority", "title"]);
  assert.ok(events.every((e) => e.actor_id === ann));
  await assert.rejects(as(ann, "update public.tasks set priority = 2 where id = $1", [id]), /tasks_priority_check/);
  await status(alice, id, "done");
  await status(alice, id, "todo");
  assert.equal((await task(id)).status, "todo");
});

test("ออกจากทีม/ลบบัญชี → งานค้างกลับกองกลาง และลบทีมได้", async () => {
  const forAmy = await create(amy);
  const forAnn = await create(ann);
  await as(alice, "delete from public.team_members where user_id = $1", [amy]);
  assert.deepEqual([(await task(forAmy)).status, (await task(forAmy)).owner_id], ["pool", null]);
  await db.query("delete from auth.users where id = $1", [ann]);
  assert.equal((await task(forAnn)).status, "pool");
  assert.equal(await affected(alice, "delete from public.teams where id = $1", [teamA]), 1);
  assert.equal((await db.query("select count(*)::int as n from public.tasks")).rows[0].n, 0);
});

// งานร่วม, สะกิด, ขอช่วย, อัปเดตประจำวัน และการแจ้งเตือน
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const alice = uid(1);
const amy = uid(2);
const ann = uid(3);
const eve = uid(4); // คนนอกทีม

let db, as, rows, team, project;

const create = async (user, owner, type = "single", parent = null) =>
  (await rows(user, "select public.create_task($1, 'งาน', $2, p_type => $3, p_parent_id => $4) as id", [project, owner, type, parent]))[0].id;
const task = async (id) => (await db.query("select * from public.tasks where id = $1", [id])).rows[0];
const status = (user, id, value) => as(user, "select public.set_task_status($1, $2)", [id, value]);
const inbox = async (user) => rows(user, "select type, task_id, count from public.notifications order by created_at");

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [alice, "alice@example.com"],
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [eve, "eve@example.com"],
  ]));
  team = (await rows(alice, "select public.create_team('A') as id"))[0].id;
  for (const id of [amy, ann]) await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, id]);
  await rows(eve, "select public.create_team('E')");
  project = (await rows(alice, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [team]))[0].id;
});
after(() => db.close());

test("มอบงานแล้วผู้รับได้แจ้งเตือน รับงานแล้วผู้มอบได้ เรื่องเดียวกันรวมเป็นรายการเดียว", async () => {
  const id = await create(alice, amy);
  assert.deepEqual((await inbox(amy)).map((n) => n.type), ["assigned"]);
  await as(amy, "select public.respond_task($1, 'accept')", [id]);
  assert.ok((await inbox(alice)).some((n) => n.type === "accepted" && n.task_id === id));
  assert.deepEqual(await rows(eve, "select * from public.notifications where user_id <> $1", [eve]), []);

  const other = await create(alice, ann);
  await as(alice, "select public.assign_task($1, $2)", [other, alice]);
  await as(alice, "select public.assign_task($1, $2)", [other, ann]);
  const assigned = (await inbox(ann)).filter((n) => n.task_id === other);
  assert.deepEqual(assigned.map((n) => [n.type, n.count]), [["assigned", 2]]);
});

test("แบ่งงานย่อย: งานใหญ่เสร็จเองเมื่อทุกชิ้นเสร็จ ปิดเองก่อนไม่ได้", async () => {
  const parent = await create(alice, null, "split");
  assert.equal((await task(parent)).coordinator_id, alice);
  const a = await create(alice, alice, "single", parent);
  const b = await create(alice, amy, "single", parent);
  await assert.rejects(status(alice, parent, "done"), /งานย่อยที่ยังไม่เสร็จ/);
  await as(amy, "select public.respond_task($1, 'accept')", [b]);
  await status(alice, a, "done");
  await status(amy, b, "done");
  assert.equal((await task(parent)).status, "done");
  assert.ok((await inbox(alice)).some((n) => n.type === "progress" && n.task_id === parent));
});

test("ทุกคนทำเหมือนกัน: ติ๊กครบทุกคนแล้วเสร็จ ปิดเองได้เฉพาะผู้ประสานงาน", async () => {
  const id = await create(alice, null, "checklist");
  await as(alice, "select public.set_participant($1, $2, 'member')", [id, amy]);
  await assert.rejects(as(eve, "select public.set_participant($1, $2, 'member')", [id, eve]), /ไม่พบงาน/);
  await assert.rejects(as(ann, "select public.toggle_my_part($1)", [id]), /ไม่ได้อยู่ในงานนี้/);
  await as(alice, "select public.toggle_my_part($1)", [id]);
  assert.equal((await task(id)).status, "todo");
  await as(amy, "select public.toggle_my_part($1)", [id]);
  assert.equal((await task(id)).status, "done");

  const together = await create(alice, null, "together");
  await assert.rejects(status(ann, together, "done"), /เฉพาะผู้ประสานงาน/);
  await status(alice, together, "done");
});

test("สะกิด: วันละครั้งต่องาน เห็นเฉพาะผู้ส่งและผู้รับ", async () => {
  const id = await create(alice, alice);
  await as(amy, "select public.nudge($1, 'ขอเช็กความคืบหน้านิดนึงนะ')", [id]);
  await assert.rejects(as(amy, "select public.nudge($1, 'อีกที')", [id]), /วันนี้สะกิด/);
  assert.equal((await rows(alice, "select * from public.nudges")).length, 1);
  assert.equal((await rows(ann, "select * from public.nudges")).length, 0);
  assert.ok((await inbox(alice)).some((n) => n.type === "nudge"));
});

test("ขอช่วย: งานติดธง ฉันช่วยได้ → เป็นผู้ช่วยทันที", async () => {
  const id = await create(alice, alice);
  await as(alice, "select public.ask_help($1, 'ขอข้อมูลยอดขาย')", [id]);
  assert.equal((await task(id)).is_blocked, true);
  assert.ok((await inbox(ann)).some((n) => n.type === "help_team"));
  const [req] = await rows(ann, "select id from public.help_requests where task_id = $1", [id]);
  assert.deepEqual(await rows(eve, "select * from public.help_requests"), []);
  await as(ann, "select public.offer_help($1)", [req.id]);
  const [helper] = await rows(alice, "select user_id, role from public.task_participants where task_id = $1 and role = 'helper'", [id]);
  assert.equal(helper.user_id, ann);
  await assert.rejects(as(amy, "select public.offer_help($1)", [req.id]), /ปิดไปแล้ว/);
});

test("อัปเดตประจำวัน: วันละรายการ ช่องติดขัดขึ้นบอร์ดขอช่วย ลบออกได้", async () => {
  await as(amy, "select public.submit_daily($1, 'เมื่อวาน', 'วันนี้', 'ติดเรื่อง A', false)", [team]);
  await as(amy, "select public.submit_daily($1, 'เมื่อวาน', 'วันนี้ 2', 'ติดเรื่อง B', false)", [team]);
  const updates = await rows(alice, "select today from public.daily_updates where user_id = $1", [amy]);
  assert.deepEqual(updates.map((u) => u.today), ["วันนี้ 2"]);
  const reqs = await rows(alice, "select note from public.help_requests where daily_update_id is not null");
  assert.deepEqual(reqs.map((r) => r.note), ["ติดเรื่อง B"]);
  await as(amy, "select public.submit_daily($1, '', '', '', true)", [team]);
  assert.equal((await rows(alice, "select * from public.help_requests where daily_update_id is not null")).length, 0);
  await assert.rejects(as(eve, "select public.submit_daily($1, '', '', '', false)", [team]), /ไม่ได้อยู่ในทีม/);
});

test("คอมเมนต์ @พูดถึง: คนที่ถูกพูดถึงได้แจ้งเตือนและติดตามอัตโนมัติ (คนนอกทีมไม่นับ)", async () => {
  const id = await create(alice, alice);
  await as(alice, "insert into public.comments (task_id, author_id, body, mentions) values ($1, $2, 'ดูหน่อย', $3)", [id, alice, [amy, eve]]);
  assert.ok((await inbox(amy)).some((n) => n.type === "mention" && n.task_id === id));
  assert.ok(!(await rows(eve, "select * from public.notifications where task_id = $1", [id])).length);
  const watchers = (await db.query("select user_id from public.watchers where task_id = $1", [id])).rows.map((r) => r.user_id);
  assert.ok(watchers.includes(amy) && !watchers.includes(eve));
});

test("แจ้งเตือนและ push subscription อ่านได้เฉพาะเจ้าของ ส่งชุด push ต้องใช้คีย์ลับ", async () => {
  await as(amy, "insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://p/1', 'k', 'a')", [amy]);
  assert.deepEqual(await rows(alice, "select * from public.push_subscriptions"), []);
  await assert.rejects(as(alice, "insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://p/2', 'k', 'a')", [amy]), /row-level security/);
  await assert.rejects(as(amy, "select * from public.take_push_batch()"), /permission denied/);
  const batch = (await db.query("select * from public.take_push_batch()")).rows;
  assert.ok(batch.length > 0 && batch.every((b) => b.user_id === amy));
  assert.equal((await db.query("select * from public.take_push_batch()")).rows.length, 0);
});

test("งานตามเวลา: เตือนอัปเดตประจำวันวันละครั้ง และเตือนงานค้างตอบรับครั้งเดียว", async () => {
  await db.query("update public.teams set daily_time = '00:00'");
  await db.query("select private.run_schedules()");
  await db.query("select private.run_schedules()");
  const reminders = await rows(ann, "select * from public.notifications where type = 'daily_reminder'");
  assert.equal(reminders.length, 1);
  assert.equal((await rows(amy, "select * from public.notifications where type = 'daily_reminder'")).length, 0); // ส่งแล้ว

  const id = await create(alice, ann);
  await db.query("update public.task_events set created_at = now() - interval '2 days' where task_id = $1", [id]);
  await db.query("select private.run_schedules()");
  await db.query("select private.run_schedules()");
  const pending = await rows(ann, "select * from public.notifications where type = 'pending_reminder' and task_id = $1", [id]);
  assert.equal(pending.length, 1);
});

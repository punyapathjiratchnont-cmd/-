// ลิงก์เชิญ เช็กลิสต์ และการตรวจงาน
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const alice = uid(1);
const amy = uid(2);
const ann = uid(3);
const eve = uid(4); // คนนอกทีม

let db, as, rows, affected, team, project;

const newLink = async (user = alice) =>
  (await rows(user, "insert into public.team_invite_links (team_id, created_by) values ($1, $2) returning id, token", [team, user]))[0];
const join = (user, token) => as(user, "select public.join_team($1)", [token]);
const create = async (owner) => (await rows(alice, "select public.create_task($1, 'งาน', $2) as id", [project, owner]))[0].id;
const task = async (id) => (await db.query("select * from public.tasks where id = $1", [id])).rows[0];
const status = (user, id, value) => as(user, "select public.set_task_status($1, $2)", [id, value]);

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [alice, "alice@example.com"],
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [eve, "eve@example.com"],
  ]));
  team = (await rows(alice, "select public.create_team('A') as id"))[0].id;
  const { token } = await newLink();
  await join(amy, token);
  await join(ann, token);
  project = (await rows(amy, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [team]))[0].id;
});
after(() => db.close());

test("ลิงก์เชิญ: นับครั้ง หมดอายุ และคนนอกมองไม่เห็นรายการลิงก์", async () => {
  const link = await newLink(amy); // สมาชิกคนไหนก็สร้างได้
  assert.deepEqual(await rows(eve, "select * from public.team_invite_links"), []);
  await assert.rejects(newLink(eve), /row-level security/);
  assert.equal((await rows(eve, "select public.preview_invite($1) as name", [link.token]))[0].name, "A");
  await join(amy, link.token); // เป็นสมาชิกอยู่แล้ว ไม่นับครั้ง
  assert.equal((await db.query("select uses from public.team_invite_links where id = $1", [link.id])).rows[0].uses, 0);

  await db.query("update public.team_invite_links set uses = max_uses where id = $1", [link.id]);
  await assert.rejects(join(eve, link.token), /ใช้ไม่ได้แล้ว/);
  await db.query("update public.team_invite_links set uses = 0, expires_at = now() where id = $1", [link.id]);
  await assert.rejects(join(eve, link.token), /ใช้ไม่ได้แล้ว/);
  await assert.rejects(join(eve, "nope"), /ใช้ไม่ได้แล้ว/);
  await assert.rejects(as(null, "select public.join_team($1)", [link.token]), /permission denied/);
});

test("เอาคนออกจากทีมแล้วลิงก์เก่าใช้ไม่ได้", async () => {
  await join(eve, (await newLink()).token);
  const old = await newLink();
  await as(alice, "delete from public.team_members where user_id = $1", [eve]);
  await assert.rejects(join(eve, old.token), /ใช้ไม่ได้แล้ว/);
});

test("เช็กลิสต์: สมาชิกติ๊กได้และมีประวัติ คนนอกทำไม่ได้", async () => {
  const id = await create(alice);
  const [item] = await rows(amy, "insert into public.checklist_items (task_id, title) values ($1, 'ข้อ 1') returning id", [id]);
  assert.equal(await affected(ann, "update public.checklist_items set done = true where id = $1", [item.id]), 1);
  assert.deepEqual(await rows(eve, "select * from public.checklist_items"), []);
  assert.equal(await affected(eve, "delete from public.checklist_items where id = $1", [item.id]), 0);
  await assert.rejects(as(eve, "insert into public.checklist_items (task_id, title) values ($1, 'x')", [id]), /row-level security/);
  const types = (await rows(alice, "select type from public.task_events where task_id = $1 and type like 'item%' order by created_at", [id])).map((r) => r.type);
  assert.deepEqual(types, ["item_added", "item_done"]);
});

test("ตรวจงาน: เลือกตัวเองไม่ได้ ต้องส่งตรวจ และมีแค่ผู้ตรวจที่ตัดสินได้", async () => {
  const id = await create(alice);
  await assert.rejects(as(alice, "select public.set_reviewer($1, $2)", [id, alice]), /ไม่ใช่ผู้รับ/);
  await assert.rejects(status(alice, id, "review"), /เลือกผู้ตรวจ/);
  await as(alice, "select public.set_reviewer($1, $2)", [id, amy]);
  await assert.rejects(status(alice, id, "done"), /ส่งตรวจแทน/);
  await status(alice, id, "review");
  for (const user of [alice, ann]) {
    await assert.rejects(as(user, "select public.review_task($1, true)", [id]), /เฉพาะผู้ตรวจ/);
  }
  await assert.rejects(as(amy, "select public.review_task($1, false, ' ')", [id]), /ต้องแก้อะไร/);
  await as(amy, "select public.review_task($1, false, 'แก้หัวข้อ')", [id]);
  assert.equal((await task(id)).status, "doing");
  assert.equal((await rows(alice, "select body from public.comments where task_id = $1", [id]))[0].body, "แก้หัวข้อ");
  await status(alice, id, "review");
  await as(amy, "select public.review_task($1, true)", [id]);
  assert.equal((await task(id)).status, "done");
});

test("ผู้ตรวจออกจากทีมหรือกลายเป็นผู้รับ → ปลดผู้ตรวจ ไม่ค้างรอตรวจ", async () => {
  const id = await create(alice);
  await as(alice, "select public.set_reviewer($1, $2)", [id, ann]);
  await status(alice, id, "review");
  await as(alice, "delete from public.team_members where user_id = $1", [ann]);
  assert.deepEqual([(await task(id)).reviewer_id, (await task(id)).status], [null, "doing"]);

  await as(alice, "select public.set_reviewer($1, $2)", [id, amy]);
  await as(amy, "select public.assign_task($1, $2)", [id, amy]);
  assert.equal((await task(id)).reviewer_id, null);
});

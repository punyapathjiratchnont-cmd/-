// งานร่วม: โน้ตร่วม (แบบ B) แก้ได้เฉพาะส่วนตัวเอง และเปลี่ยนผู้ประสานงานต้องให้คนเดิมยินยอม
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const alice = uid(1); // ผู้ประสานงาน
const amy = uid(2); // ผู้ร่วม
const ann = uid(3); // เพื่อนในทีมที่ไม่ได้อยู่ในงาน
let db, as, rows, affected, project;

const create = async (type) => (await rows(alice, "select public.create_task($1, 'งานร่วม', null, p_type => $2) as id", [project, type]))[0].id;
const task = async (id) => (await db.query("select * from public.tasks where id = $1", [id])).rows[0];

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [alice, "alice@example.com"],
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
  ]));
  const [{ id: team }] = await rows(alice, "select public.create_team('A') as id");
  for (const id of [amy, ann]) await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, id]);
  [{ id: project }] = await rows(alice, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [team]);
});
after(() => db.close());

test("แบบ B: ผู้ร่วมและผู้ประสานงานแก้โน้ตร่วมได้ คนที่ไม่ได้อยู่ในงานแก้ไม่ได้ และลงประวัติ", async () => {
  const id = await create("together");
  await as(alice, "select public.set_participant($1, $2, 'member')", [id, amy]);
  await as(amy, "select public.set_shared_note($1, 'วาระ: เปิดตัว')", [id]);
  await as(alice, "select public.set_shared_note($1, 'วาระ: เปิดตัว + งบ')", [id]);
  assert.equal((await task(id)).shared_note, "วาระ: เปิดตัว + งบ");
  await assert.rejects(as(ann, "select public.set_shared_note($1, 'แอบแก้')", [id]), /ผู้ร่วมงาน/);
  const log = await rows(alice, "select actor_id from public.task_events where task_id = $1 and type = 'note' order by created_at", [id]);
  assert.deepEqual(log.map((e) => e.actor_id), [amy, alice]);
});

test("คนที่ไม่ใช่ผู้ประสานงานแก้ ลบ หรือเพิ่มคนอื่นในงานร่วมไม่ได้ แต่ทำส่วนของตัวเองได้", async () => {
  const id = await create("checklist");
  await as(alice, "select public.set_participant($1, $2, 'member')", [id, amy]);
  await assert.rejects(as(amy, "update public.tasks set title = 'ชื่อใหม่' where id = $1", [id]), /ผู้ประสานงาน/);
  await assert.rejects(as(amy, "select public.delete_task($1)", [id]), /ผู้ประสานงาน/);
  await assert.rejects(as(amy, "select public.set_participant($1, $2, 'member')", [id, ann]), /ผู้ประสานงาน/);
  await as(amy, "select public.toggle_my_part($1)", [id]);
  await as(amy, "update public.tasks set is_blocked = true where id = $1", [id]); // ธงติดขัดยกได้ทุกคน
  await as(ann, "select public.set_participant($1, $2, 'helper')", [id, ann]); // ขอช่วยตัวเองได้
  assert.equal(await affected(alice, "update public.tasks set title = 'ผู้ประสานงานแก้ได้' where id = $1", [id]), 1);

  const parent = await create("split");
  await assert.rejects(rows(amy, "select public.create_task($1, 'ย่อย', $2, p_parent_id => $3) as id", [project, amy, parent]), /ผู้ประสานงาน/);
});

test("เปลี่ยนผู้ประสานงาน: คนอื่นยึดไม่ได้ ขอได้ (แจ้งคนเดิม) และคนเดิมส่งต่อได้", async () => {
  const id = await create("together");
  await as(alice, "select public.set_participant($1, $2, 'member')", [id, amy]);
  await assert.rejects(as(amy, "select public.assign_task($1, $2)", [id, amy]), /ผู้ประสานงานคนเดิม/);
  await as(amy, "select public.request_coordinator($1)", [id]);
  assert.ok((await rows(alice, "select 1 from public.notifications where type = 'coordinator_request' and task_id = $1", [id])).length);
  await as(alice, "select public.assign_task($1, $2)", [id, amy]);
  await as(amy, "select public.respond_task($1, 'accept')", [id]);
  assert.equal((await task(id)).coordinator_id, amy);
});

// To-do list ของทีม: หัวข้องาน งานย่อย ผู้รับหลายคน แท็กโปรเจกต์ และงานเปิดรับ
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const out = uid(3);
let db, as, rows, affected, team, todo;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
  [{ id: todo }] = await rows(amy, "insert into public.team_todos (team_id, title, tag) values ($1, 'ทำเว็บ', 'เว็บใหม่') returning id", [team]);
});
after(() => db.close());

const assign = (by, who) => as(by, "insert into public.todo_assignees (todo_id, user_id) values ($1, $2)", [todo, who]);

test("ทุกคนในทีมเพิ่มงานย่อย ติ๊ก และมอบงานให้หลายคนได้", async () => {
  const [{ id }] = await rows(ann, "insert into public.todo_items (todo_id, title) values ($1, 'หน้าแรก') returning id", [todo]);
  assert.equal(await affected(amy, "update public.todo_items set done_at = now() where id = $1", [id]), 1);
  await assign(amy, ann);
  await assign(ann, amy);
  assert.equal((await rows(amy, "select * from public.todo_assignees")).length, 2);
  assert.equal(await affected(ann, "update public.team_todos set done_at = now(), tag = null where id = $1", [todo]), 1);
});

test("คนนอกทีมไม่เห็น ไม่แตะ รับงานไม่ได้ และมอบงานให้คนนอกไม่ได้", async () => {
  assert.deepEqual(await rows(out, "select * from public.team_todos"), []);
  assert.deepEqual(await rows(out, "select * from public.todo_items"), []);
  assert.deepEqual(await rows(out, "select * from public.todo_assignees"), []);
  assert.equal(await affected(out, "delete from public.team_todos"), 0);
  await assert.rejects(assign(out, out), /row-level security/);
  await assert.rejects(assign(amy, out), /row-level security/);
  await assert.rejects(as(out, "insert into public.todo_items (todo_id, title) values ($1, 'x')", [todo]), /row-level security/);
});

test("ออกจากทีมแล้วหลุดจากงาน และลบงานแล้วงานย่อยหายตาม", async () => {
  await db.query("delete from public.team_members where user_id = $1", [ann]);
  assert.deepEqual((await rows(amy, "select user_id from public.todo_assignees")).map((r) => r.user_id), [amy]);
  assert.equal(await affected(amy, "delete from public.team_todos where id = $1", [todo]), 1);
  assert.deepEqual((await db.query("select * from public.todo_items")).rows, []);
});

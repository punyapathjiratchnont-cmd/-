// ปฏิทินทีม: ทุกคนในทีมเพิ่ม แก้ ลบ เป้าหมายและเช็คพอยต์ได้ คนนอกทีมไม่เห็นและแตะไม่ได้
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const out = uid(3);
let db, as, rows, affected, team, goal;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
  [{ id: goal }] = await rows(amy, "insert into public.team_goals (team_id, name, color) values ($1, 'เปิดตัวเว็บ', 'blue') returning id", [team]);
});
after(() => db.close());

const addPoint = (user, title = "ดีไซน์เสร็จ") =>
  rows(user, "insert into public.checkpoints (goal_id, title, due_date) values ($1, $2, '2026-12-05') returning id, created_by", [goal, title]);

test("เพื่อนร่วมทีมเห็น แก้ ติ๊กถึงแล้ว และลบของคนอื่นได้", async () => {
  const [{ id, created_by }] = await addPoint(amy);
  assert.equal(created_by, amy);
  assert.equal((await rows(ann, "select title from public.checkpoints"))[0].title, "ดีไซน์เสร็จ");
  assert.equal(await affected(ann, "update public.checkpoints set title = 'x', due_date = '2026-12-06', done_at = now() where id = $1", [id]), 1);
  assert.equal(await affected(ann, "update public.team_goals set name = 'ใหม่', color = 'red' where id = $1", [goal]), 1);
  assert.equal(await affected(ann, "delete from public.checkpoints where id = $1", [id]), 1);
});

test("คนนอกทีมและคนไม่ล็อกอินไม่เห็นและแตะไม่ได้", async () => {
  await addPoint(amy);
  assert.deepEqual(await rows(out, "select * from public.team_goals"), []);
  assert.deepEqual(await rows(out, "select * from public.checkpoints"), []);
  assert.equal(await affected(out, "update public.checkpoints set title = 'x'"), 0);
  assert.equal(await affected(out, "delete from public.team_goals"), 0);
  await assert.rejects(addPoint(out), /row-level security/);
  await assert.rejects(as(out, "insert into public.team_goals (team_id, name) values ($1, 'x')", [team]), /row-level security/);
  await assert.rejects(as(null, "select * from public.team_goals"), /permission denied/);
});

test("ย้ายเป้าหมายข้ามทีมหรือปลอมคนสร้างไม่ได้ และดักค่าผิด", async () => {
  await assert.rejects(as(amy, "update public.team_goals set team_id = $1", [team]), /permission denied/);
  await assert.rejects(as(amy, "insert into public.team_goals (team_id, name, created_by) values ($1, 'x', $2)", [team, ann]), /permission denied/);
  await assert.rejects(as(amy, "insert into public.team_goals (team_id, name) values ($1, '   ')", [team]), /check constraint/);
  await assert.rejects(as(amy, "insert into public.team_goals (team_id, name, color) values ($1, 'x', 'pink')", [team]), /check constraint/);
});

test("ลบเป้าหมายแล้วเช็คพอยต์หายตาม และ run-now.sql รันซ้ำได้", async () => {
  assert.equal(await affected(ann, "delete from public.team_goals where id = $1", [goal]), 1);
  assert.deepEqual(await rows(amy, "select * from public.checkpoints"), []);
  const sql = await readFile(new URL("../run-now.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
});

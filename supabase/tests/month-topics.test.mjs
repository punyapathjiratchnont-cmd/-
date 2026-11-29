// แผนใหญ่รายเดือน: ทุกคนในทีมเห็น แก้ ลบได้ คนนอกทีมไม่เห็น เก็บเป็นวันแรกของเดือน
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const out = uid(3);
let db, as, rows, affected, team;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
});
after(() => db.close());

const add = (user, month = "2026-12-01", title = "ออกกำลังกาย") =>
  rows(user, "insert into public.month_topics (team_id, month, title) values ($1, $2, $3) returning id, created_by", [team, month, title]);

test("เพื่อนร่วมทีมเห็น แก้ และลบได้ คนนอกทีมไม่เห็นและเพิ่มไม่ได้", async () => {
  const [{ id, created_by }] = await add(amy);
  assert.equal(created_by, amy);
  assert.deepEqual(await rows(out, "select * from public.month_topics"), []);
  await assert.rejects(add(out), /row-level security/);
  assert.equal(await affected(ann, "update public.month_topics set title = 'วิ่ง' where id = $1", [id]), 1);
  assert.equal(await affected(ann, "delete from public.month_topics where id = $1", [id]), 1);
});

test("ดักค่าผิดและห้ามปลอมคนเขียน", async () => {
  await assert.rejects(add(amy, "2026-12-15"), /check constraint/);
  await assert.rejects(add(amy, "2026-12-01", "  "), /check constraint/);
  await assert.rejects(as(amy, "insert into public.month_topics (team_id, month, title, created_by) values ($1, '2026-12-01', 'x', $2)", [team, ann]), /permission denied/);
});

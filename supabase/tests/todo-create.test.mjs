// สร้างงานครบในครั้งเดียว และความคิดเห็นลบได้เฉพาะของตัวเอง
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

const create = (by, people = [], items = []) =>
  rows(
    by,
    `select public.create_todo(gen_random_uuid(), $1, 'งานใหม่', 'รายละเอียดยาว', ' เว็บ ', '2026-12-01', '2026-12-05', 1::smallint, '{ด่วน}', $2::uuid[], $3::text[]) as id`,
    [team, people, items],
  );
const total = async () => (await db.query("select count(*)::int as n from public.team_todos")).rows[0].n;

test("บันทึกครบ ข้ามงานย่อยว่าง คนซ้ำนับครั้งเดียว", async () => {
  const [{ id }] = await create(amy, [amy, amy], ["หนึ่ง", "  ", "สอง", "สาม"]);
  const [todo] = await rows(amy, "select tag, details, priority, labels, due_date::text, deadline::text from public.team_todos where id = $1", [id]);
  assert.deepEqual(todo, { tag: "เว็บ", details: "รายละเอียดยาว", priority: 1, labels: ["ด่วน"], due_date: "2026-12-01", deadline: "2026-12-05" });
  const items = await rows(amy, "select title from public.todo_items where todo_id = $1 order by created_at", [id]);
  assert.deepEqual(items.map((r) => r.title), ["หนึ่ง", "สอง", "สาม"]);
  assert.equal((await rows(amy, "select * from public.todo_assignees where todo_id = $1", [id])).length, 1);
});

test("มีคนนอกทีมแล้วไม่เหลืองานค้างครึ่ง ๆ และคนนอกสร้างไม่ได้", async () => {
  const n = await total();
  await assert.rejects(create(amy, [out]), /row-level security/);
  await assert.rejects(create(out), /row-level security/);
  assert.equal(await total(), n);
});

test("ความคิดเห็น: เพื่อนอ่านได้แต่ลบของคนอื่นไม่ได้ คนนอกไม่เห็นและเขียนไม่ได้", async () => {
  const [{ id }] = await create(amy);
  await as(amy, "insert into public.todo_comments (todo_id, body) values ($1, 'ดูให้ด้วย')", [id]);
  assert.equal((await rows(ann, "select body from public.todo_comments"))[0].body, "ดูให้ด้วย");
  assert.equal(await affected(ann, "delete from public.todo_comments"), 0);
  assert.deepEqual(await rows(out, "select * from public.todo_comments"), []);
  await assert.rejects(as(out, "insert into public.todo_comments (todo_id, body) values ($1, 'x')", [id]), /row-level security/);
  await assert.rejects(as(ann, "insert into public.todo_comments (todo_id, body, created_by) values ($1, 'x', $2)", [id, amy]), /permission denied/);
  assert.equal(await affected(amy, "delete from public.todo_comments"), 1);
  const [{ ok }] = await rows(out, "select private.can_access_todo_file($1) as ok", [`${id}/a`]);
  assert.equal(ok, false);
});

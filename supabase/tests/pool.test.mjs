// กองกลาง: จำวันที่เข้ากองกลาง (ใช้เตือนงานค้างเกิน 7 วัน) และหยิบได้คนเดียว
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
let db, as, rows, project;

const since = async (id) => (await db.query("select pool_since from public.tasks where id = $1", [id])).rows[0].pool_since;

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
  ]));
  const [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
  [{ id: project }] = await rows(amy, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [team]);
});
after(() => db.close());

test("เข้ากองกลางแล้วจำวันที่ หยิบไปแล้วล้าง ถูกปฏิเสธกลับมานับใหม่", async () => {
  const [{ id }] = await rows(amy, "select public.create_task($1, 'งานกลาง') as id", [project]);
  assert.ok(await since(id));
  await as(ann, "select public.claim_task($1)", [id]);
  assert.equal(await since(id), null);

  const [{ id: other }] = await rows(amy, "select public.create_task($1, 'มอบ', $2) as id", [project, ann]);
  assert.equal(await since(other), null);
  await db.query("update public.tasks set assigned_by = null where id = $1", [other]);
  await as(ann, "select public.respond_task($1, 'reject', 'ไม่ว่าง')", [other]);
  assert.ok(await since(other));
});

test("หยิบพร้อมกัน: คนแรกได้ อีกคนเห็น \"มีคนหยิบไปแล้ว\"", async () => {
  const [{ id }] = await rows(amy, "select public.create_task($1, 'แย่งกัน') as id", [project]);
  const results = await Promise.allSettled([as(amy, "select public.claim_task($1)", [id]), as(ann, "select public.claim_task($1)", [id])]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(String(results.find((r) => r.status === "rejected").reason), /มีคนหยิบไปแล้ว/);
});

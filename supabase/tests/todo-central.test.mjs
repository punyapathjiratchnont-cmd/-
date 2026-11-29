// งานกลาง (สร้างโดยไม่ระบุคน) และการจำว่าใครเป็นคนใส่ผู้รับแต่ละคน
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
let db, as, rows, team;

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
});
after(() => db.close());

const create = async (people) =>
  (await rows(amy, "select public.create_todo(gen_random_uuid(), $1, 'งาน', '', '', null, null, 4::smallint, '{}', $2::uuid[], '{}') as id", [team, people]))[0].id;
const info = async (id) => (await rows(amy, "select central, created_by from public.team_todos where id = $1", [id]))[0];
const givers = async (id) => (await rows(amy, "select user_id, added_by from public.todo_assignees where todo_id = $1", [id])).map((r) => [r.user_id, r.added_by]);

test("ไม่ระบุคน = งานกลาง และคนกดรับถูกจำว่ารับเอง", async () => {
  const id = await create([]);
  assert.deepEqual(await info(id), { central: true, created_by: amy });
  await as(ann, "insert into public.todo_assignees (todo_id, user_id) values ($1, $2)", [id, ann]);
  assert.deepEqual(await givers(id), [[ann, ann]]);
  assert.equal((await info(id)).central, true);
});

test("ระบุคน = ไม่ใช่งานกลาง จำคนมอบ และปลอมคนมอบไม่ได้", async () => {
  const id = await create([ann]);
  assert.equal((await info(id)).central, false);
  assert.deepEqual(await givers(id), [[ann, amy]]);
  await assert.rejects(as(ann, "insert into public.todo_assignees (todo_id, user_id, added_by) values ($1, $2, $3)", [id, amy, ann]), /permission denied/);
});

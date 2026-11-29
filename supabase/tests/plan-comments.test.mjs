// คอมเมนต์ในโปรเจกต์/เป้าหมาย: @พูดถึงแล้วได้แจ้งเตือนและติดตามอัตโนมัติ ผู้ติดตามได้แจ้งเตือนคอมเมนต์ถัดไป
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const ben = uid(3);
const out = uid(4);
let db, as, rows, team, project, goal;

const comment = (user, entity, id, body, mentions = []) =>
  as(user, "insert into public.plan_comments (team_id, entity, entity_id, body, mentions) values ($1, $2, $3, $4, $5::uuid[])", [team, entity, id, body, mentions]);
const inbox = async (user, type) => (await db.query("select body, url from public.notifications where user_id = $1 and type = $2", [user, type])).rows;

before(async () => {
  ({ db, as, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [ben, "ben@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  for (const id of [ann, ben]) await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, id]);
  await rows(out, "select public.create_team('B')");
  [{ id: project }] = await rows(amy, "insert into public.projects (team_id, name) values ($1, 'เว็บ') returning id", [team]);
  [{ id: goal }] = await rows(amy, "insert into public.goals (team_id, name) values ($1, 'เปิดตัว') returning id", [team]);
});
after(() => db.close());

test("@พูดถึงในโปรเจกต์: คนถูกพูดถึงได้แจ้งเตือน กลายเป็นผู้ติดตาม แล้วได้แจ้งคอมเมนต์ถัดไป", async () => {
  await comment(amy, "project", project, "@แอน ช่วยดูหน่อย", [ann, out]);
  assert.equal((await inbox(ann, "mention")).length, 1);
  assert.equal((await inbox(ann, "mention"))[0].url, `/goals/${project}`);
  assert.deepEqual(await inbox(out, "mention"), []); // คนนอกทีมไม่นับ
  await comment(ben, "project", project, "ผมดูให้แล้ว");
  assert.equal((await inbox(ann, "watch")).length, 1);
  assert.equal((await inbox(amy, "watch")).length, 1); // คนเขียนคนแรกติดตามอัตโนมัติ
});

test("@พูดถึงในเป้าหมาย และคนนอกทีมอ่าน/เขียนไม่ได้ โยงข้ามทีมไม่ได้", async () => {
  await comment(amy, "goal", goal, "@เบน ดูเป้าหมายนี้", [ben]);
  assert.equal((await inbox(ben, "mention")).length, 1);
  assert.deepEqual(await rows(out, "select * from public.plan_comments"), []);
  await assert.rejects(comment(out, "goal", goal, "x"), /row-level security/);
  const [{ id: theirTeam }] = await rows(out, "select id from public.teams");
  await assert.rejects(
    as(out, "insert into public.plan_comments (team_id, entity, entity_id, body) values ($1, 'goal', $2, 'แอบ')", [theirTeam, goal]),
    /ไม่พบ/,
  );
});

test("ติดตาม/เลิกติดตามเองได้", async () => {
  await as(ben, "select public.set_plan_watch('project', $1, false)", [project]);
  await comment(amy, "project", project, "อัปเดตอีกรอบ");
  assert.equal((await inbox(ben, "watch")).length, 0);
  await as(ben, "select public.set_plan_watch('project', $1, true)", [project]);
  await comment(amy, "project", project, "อีกรอบ");
  assert.equal((await inbox(ben, "watch")).length, 1);
});

// ทีมแบนราบ ลิงก์เชิญ และการออกจากทีม (งานกลับกองกลาง + แจ้งทีม + ประวัติยังอยู่)
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const ben = uid(3);
const out = uid(4);
let db, as, rows, affected, team, link;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [ben, "ben@example.com"],
    [out, "out@example.com"],
  ]));
  [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("update public.profiles set display_name = 'แอน' where id = $1", [ann]);
});
after(() => db.close());

test("สมาชิกคนไหนก็สร้างลิงก์เชิญได้ ลิงก์หมดอายุใน 7 วันและยกเลิกได้", async () => {
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
  [link] = await rows(ann, "insert into public.team_invite_links (team_id, created_by) values ($1, $2) returning id, token, extract(day from expires_at - created_at)::int as ttl", [team, ann]);
  assert.equal(link.ttl, 7);
  await as(ben, "select public.join_team($1)", [link.token]);
  assert.equal((await rows(ben, "select * from public.team_members")).length, 3);
  assert.equal(await affected(ben, "delete from public.team_invite_links where id = $1", [link.id]), 1);
  await assert.rejects(as(out, "select public.join_team($1)", [link.token]));
  assert.deepEqual(await rows(out, "select * from public.teams"), []);
});

test("ไม่มีผู้ดูแล: ทุกคนสิทธิ์เท่ากัน จัดการสมาชิกและตั้งค่าทีมได้", async () => {
  assert.equal(await affected(ben, "update public.teams set name = 'B' where id = $1", [team]), 1);
  assert.equal(await affected(ann, "update public.team_members set is_admin = false where user_id = $1", [amy]), 1);
  // ไม่มีกฎ "ต้องเหลือผู้ดูแล" แล้ว
  assert.equal((await rows(amy, "select count(*)::int as n from public.team_members where is_admin")).at(0).n, 0);
});

test("ออกจากทีม: งานค้างกลับกองกลาง เพื่อนได้แจ้งเตือน ประวัติและคอมเมนต์ยังอยู่", async () => {
  const [{ id: todo }] = await rows(amy, "select public.create_todo(gen_random_uuid(), $1, 'งาน', '', '', null, null, 4::smallint, '{}', $2::uuid[], '{}') as id", [team, [ann]]);
  await as(ann, "insert into public.todo_comments (todo_id, body) values ($1, 'ฝากด้วย')", [todo]);
  assert.equal((await rows(amy, "select central from public.team_todos where id = $1", [todo]))[0].central, false);

  assert.equal(await affected(ann, "delete from public.team_members where user_id = $1", [ann]), 1);

  assert.equal((await rows(amy, "select central from public.team_todos where id = $1", [todo]))[0].central, true);
  assert.deepEqual(await rows(amy, "select * from public.todo_assignees where todo_id = $1", [todo]), []);
  const notes = await rows(ben, "select type, body from public.notifications where type = 'member_left'");
  assert.equal(notes.length, 1);
  assert.match(notes[0].body, /แอน/);
  const [comment] = await rows(amy, "select created_by from public.todo_comments where todo_id = $1", [todo]);
  assert.equal(comment.created_by, ann); // ยังอยู่ แต่อ่านชื่อไม่ได้แล้ว → หน้าจอแสดง "อดีตสมาชิก"
  assert.deepEqual(await rows(amy, "select display_name from public.profiles where id = $1", [ann]), []);
  assert.deepEqual(await rows(ann, "select * from public.team_todos"), []);
});

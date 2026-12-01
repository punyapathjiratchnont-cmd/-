// ทดสอบ RLS ด้วยผู้ใช้จาก 2 ทีม บน Postgres ในหน่วยความจำ (PGlite)
// จำลองเฉพาะส่วนของ Supabase ที่ migration ใช้: roles, auth.users, auth.uid()
// รัน: npm run test:db
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const alice = uid(1); // คนสร้างทีม A
const amy = uid(2); // สมาชิกทีม A
const bob = uid(3); // คนสร้างทีม B
const carol = uid(4); // ยังไม่มีทีม

let db;
let as;
let rows;
let affected;
let teamA;
let teamB;
let projectA;

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [alice, "alice@example.com"],
    [amy, "amy@example.com"],
    [bob, "bob@example.com"],
    [carol, "Carol@Example.com"],
  ]));
  teamA = (await rows(alice, "select public.create_team('ทีม A') as id"))[0].id;
  teamB = (await rows(bob, "select public.create_team('ทีม B') as id"))[0].id;
  const [link] = await rows(alice, "insert into public.team_invite_links (team_id, created_by) values ($1, $2) returning token", [teamA, alice]);
  await as(amy, "select public.join_team($1)", [link.token]);
  projectA = (await rows(amy, "insert into public.projects (team_id, name) values ($1, 'เว็บ') returning id", [teamA]))[0].id;
  await as(bob, "insert into public.projects (team_id, name) values ($1, 'ลับของ B')", [teamB]);
});

after(() => db.close());

test("ทุกตารางใน public เปิด RLS", async () => {
  const { rows: off } = await db.query(
    "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
  );
  assert.deepEqual(off, []);
});

test("แต่ละทีมเห็นเฉพาะข้อมูลของตัวเอง", async () => {
  for (const [user, team] of [[alice, teamA], [amy, teamA], [bob, teamB]]) {
    assert.deepEqual((await rows(user, "select id from public.teams")).map((r) => r.id), [team]);
    for (const table of ["team_members", "projects"]) {
      const seen = await rows(user, `select distinct team_id from public.${table}`);
      assert.deepEqual(seen.map((r) => r.team_id), [team], table);
    }
  }
  const names = await rows(bob, "select id from public.profiles");
  assert.deepEqual(names.map((r) => r.id), [bob]);
});

test("คนนอกทีมเขียนข้อมูลทีมอื่นไม่ได้", async () => {
  await assert.rejects(as(bob, "insert into public.projects (team_id, name) values ($1, 'แอบ')", [teamA]), /row-level security/);
  assert.equal(await affected(bob, "update public.projects set name = 'แฮก' where id = $1", [projectA]), 0);
  assert.equal(await affected(bob, "update public.teams set name = 'แฮก' where id = $1", [teamA]), 0);
  assert.equal(await affected(bob, "delete from public.team_members where team_id = $1", [teamA]), 0);
  assert.equal(await affected(bob, "delete from public.teams where id = $1", [teamA]), 0);
  await assert.rejects(
    as(bob, "insert into public.team_invite_links (team_id, created_by) values ($1, $2)", [teamA, bob]),
    /row-level security/,
  );
});

test("ไม่ล็อกอินอ่านหรือเรียกอะไรไม่ได้", async () => {
  await assert.rejects(as(null, "select * from public.teams"), /permission denied/);
  await assert.rejects(as(null, "select public.create_team('x')"), /permission denied/);
});

test("เพิ่มตัวเองเข้าทีมตรง ๆ หรือย้ายโปรเจกต์ข้ามทีมไม่ได้", async () => {
  await assert.rejects(as(bob, "insert into public.team_members (team_id, user_id) values ($1, $2)", [teamA, bob]), /permission denied/);
  await assert.rejects(as(amy, "update public.projects set team_id = $1 where id = $2", [teamB, projectA]), /permission denied/);
});

test("ทีมแบนราบ: สมาชิกทุกคนแก้โปรเจกต์และชื่อทีมได้ แต่แตะทีมอื่นไม่ได้", async () => {
  assert.equal(await affected(amy, "update public.projects set name = 'เว็บใหม่' where id = $1", [projectA]), 1);
  assert.equal(await affected(amy, "update public.teams set name = 'ทีม A ใหม่' where id = $1", [teamA]), 1);
  assert.equal(await affected(amy, "update public.teams set name = 'แฮ็ก' where id = $1", [teamB]), 0);
  assert.equal(await affected(amy, "delete from public.team_members where team_id = $1", [teamB]), 0);
});

test("ออกจากทีมได้แม้เป็นคนสร้างทีม และไม่เห็นข้อมูลทีมอีก", async () => {
  assert.equal(await affected(alice, "delete from public.team_members where user_id = $1", [alice]), 1);
  assert.deepEqual(await rows(alice, "select * from public.projects"), []);
});

test("สมาชิกลบทีมได้ ข้อมูลในทีมหายตาม และทีมอื่นไม่กระทบ", async () => {
  assert.equal(await affected(amy, "delete from public.teams where id = $1", [teamA]), 1);
  const { rows: left } = await db.query("select team_id from public.projects where not is_inbox");
  assert.deepEqual(left.map((r) => r.team_id), [teamB]);
});

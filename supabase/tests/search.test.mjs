// ค้นหา: ไทยไม่ครบคำ หลายคำ ชื่อคน/โปรเจกต์/แท็ก + มุมมองที่บันทึก (ส่วนตัว/แชร์ทั้งทีม)
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";
import { EMPTY_FILTERS, searchTasks } from "../../src/lib/search.ts";

const base = { description: "", owner_id: null, reviewer_id: null, project_id: "p1", status: "todo", due_date: null, priority: 4, labels: [] };
const tasks = [
  { ...base, title: "ออกแบบหน้าแรก", owner_id: "u1" },
  { ...base, title: "แก้บั๊ก", labels: ["ด่วน"], project_id: "p2", reviewer_id: "u2" },
  { ...base, title: "ประชุม", description: "สรุปงบการตลาด", owner_id: "u2", due_date: "2026-11-01" },
];
const ctx = { me: "u2", today: "2026-11-29", names: { u1: "แอนนา", u2: "เบน" }, projects: { p1: "เว็บใหม่", p2: "แอปมือถือ" } };
const find = (patch) => searchTasks(tasks, { ...EMPTY_FILTERS, ...patch }, ctx).map((t) => t.title);

test("ค้นไทยได้แม้พิมพ์ไม่ครบคำ และค้นจากรายละเอียด ชื่อคน แท็ก โปรเจกต์", () => {
  assert.deepEqual(find({ q: "ออกแบ" }), ["ออกแบบหน้าแรก"]);
  assert.deepEqual(find({ q: "การตลา" }), ["ประชุม"]);
  assert.deepEqual(find({ q: "แอนน" }), ["ออกแบบหน้าแรก"]);
  assert.deepEqual(find({ q: "ด่วน" }), ["แก้บั๊ก"]);
  assert.deepEqual(find({ q: "แอปมือ" }), ["แก้บั๊ก"]);
  assert.deepEqual(find({ q: "เว็บ หน้า" }), ["ออกแบบหน้าแรก"]);
});

test("ตัวกรองและมุมมองเริ่มต้น: เกินกำหนด / รอฉันตรวจ", () => {
  assert.deepEqual(find({ due: "late" }), ["ประชุม"]);
  assert.deepEqual(find({ owner: "me" }), ["ประชุม"]);
  assert.deepEqual(find({ reviewer: "me" }), ["แก้บั๊ก"]);
  assert.deepEqual(find({ project: "p2", label: "ด่วน", priority: "4" }), ["แก้บั๊ก"]);
});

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

test("มุมมองที่แชร์เห็นทั้งทีม มุมมองส่วนตัวเห็นแค่เจ้าของ ลบได้เฉพาะของตัวเอง", async () => {
  const save = (user, name, shared) =>
    as(user, "insert into public.saved_views (team_id, name, filters, shared) values ($1, $2, '{\"due\":\"late\"}', $3)", [team, name, shared]);
  await save(amy, "ของทีม", true);
  await save(amy, "ของฉัน", false);
  assert.deepEqual((await rows(ann, "select name from public.saved_views order by name")).map((r) => r.name), ["ของทีม"]);
  assert.equal((await rows(amy, "select * from public.saved_views")).length, 2);
  assert.deepEqual(await rows(out, "select * from public.saved_views"), []);
  assert.equal(await affected(ann, "delete from public.saved_views"), 0);
  await assert.rejects(as(ann, "insert into public.saved_views (team_id, name, filters, shared, created_by) values ($1, 'x', '{}', true, $2)", [team, amy]), /permission denied/);
  await assert.rejects(save(out, "แอบ", true), /row-level security/);
  assert.equal(await affected(amy, "delete from public.saved_views where name = 'ของทีม'"), 1);
});

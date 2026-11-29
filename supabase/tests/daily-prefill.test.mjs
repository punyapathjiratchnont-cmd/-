// อัปเดตประจำวัน: เติมช่องเมื่อวาน/วันนี้/ติดขัดจากงานจริงในฐานข้อมูล
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";
import { dailyPrefill } from "../../src/lib/daily-prefill.ts";

const amy = uid(1);
const ann = uid(2);
let db, rows, project;

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const shift = (days) => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

before(async () => {
  ({ db, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
  ]));
  const [{ id: team }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [team, ann]);
  [{ id: project }] = await rows(amy, "insert into public.projects (team_id, name) values ($1, 'P') returning id", [team]);
});
after(() => db.close());

const make = async (title, due, owner = amy) => (await rows(amy, "select public.create_task($1, $2, $3, $4::date) as id", [project, title, owner, due]))[0].id;

test("เติมจากงานจริง: ปิดเมื่อวาน / ถึงกำหนดวันนี้หรือกำลังทำ / ติดขัด ไม่เอางานคนอื่นหรืออนาคต", async () => {
  const closed = await make("ทำสไลด์", shift(-1));
  await db.query("update public.tasks set status = 'done', completed_at = ($2::date + time '15:00') at time zone 'Asia/Bangkok' where id = $1", [closed, shift(-1)]);
  const closedEarlier = await make("งานเก่า", shift(-3));
  await db.query("update public.tasks set status = 'done', completed_at = now() - interval '3 days' where id = $1", [closedEarlier]);
  await make("ส่งรายงาน", today);
  const doing = await make("ทำเว็บ", shift(5));
  await db.query("update public.tasks set status = 'doing', is_blocked = true where id = $1", [doing]);
  await make("งานอนาคต", shift(5));
  await make("งานของแอน", today, ann);

  const tasks = await rows(amy, "select title, owner_id, status, due_date::text, completed_at, is_blocked from public.tasks where deleted_at is null");
  const filled = dailyPrefill(tasks, amy, today);
  assert.equal(filled.yesterday, "• ทำสไลด์");
  assert.deepEqual(filled.today.split("\n").sort(), ["• ทำเว็บ", "• ส่งรายงาน"]);
  assert.equal(filled.blockers, "• ทำเว็บ");
});

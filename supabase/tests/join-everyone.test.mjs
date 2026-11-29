// join-everyone.sql: คนที่สมัครเสร็จได้เข้าทีมเดียวกันและใช้ปฏิทินได้ คนที่ยังสมัครไม่เสร็จไม่ถูกดึงเข้า
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
const half = uid(3);
let db, rows;

before(async () => {
  ({ db, rows } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
    [half, "half@example.com"],
  ]));
  await db.query("update public.profiles set onboarded_at = now() where id in ($1, $2)", [amy, ann]);
});
after(() => db.close());

test("รันแล้วเข้าทีมเดียวกัน มีผู้ดูแล 1 คน และรันซ้ำได้", async () => {
  const sql = await readFile(new URL("../join-everyone.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);

  const members = (await db.query("select user_id, team_id, is_admin from public.team_members")).rows;
  assert.deepEqual(members.map((m) => m.user_id).sort(), [amy, ann]);
  assert.equal(new Set(members.map((m) => m.team_id)).size, 1);
  assert.equal(members.filter((m) => m.is_admin).length, 1);

  await rows(ann, "insert into public.team_goals (team_id, name) values ($1, 'เป้า') returning id", [members[0].team_id]);
  assert.equal((await rows(amy, "select name from public.team_goals"))[0].name, "เป้า");
  assert.deepEqual(await rows(half, "select * from public.team_goals"), []);
});

// บัตรสมาชิก: ข้อมูลส่วนตัวเห็นได้เฉพาะเจ้าของ แม้แต่เพื่อนร่วมทีมก็ไม่เห็น
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb, uid } from "./harness.mjs";

const amy = uid(1);
const ann = uid(2);
let db, as, rows, affected;

const save = (user, owner, phone = "0649314222", birth = "2005-05-05") =>
  as(
    user,
    `insert into public.profile_details (user_id, birth_date, gender, phone, school, photo_path) values ($1, $2, 'female', $3, 'โรงเรียนเป็ด', $4)
     on conflict (user_id) do update set phone = excluded.phone`,
    [owner, birth, phone, `${owner}/photo.jpg`],
  );

before(async () => {
  ({ db, as, rows, affected } = await createTestDb([
    [amy, "amy@example.com"],
    [ann, "ann@example.com"],
  ]));
  const [{ id }] = await rows(amy, "select public.create_team('A') as id");
  await db.query("insert into public.team_members (team_id, user_id) values ($1, $2)", [id, ann]);
});
after(() => db.close());

test("เจ้าของบันทึกและอ่านได้ เพื่อนร่วมทีมอ่าน/แก้/ลบไม่ได้", async () => {
  await save(amy, amy);
  await save(amy, amy, "0897654321");
  assert.equal((await rows(amy, "select phone from public.profile_details"))[0].phone, "0897654321");
  assert.deepEqual(await rows(ann, "select * from public.profile_details"), []);
  assert.equal(await affected(ann, "update public.profile_details set school = 'x'"), 0);
  assert.equal(await affected(ann, "delete from public.profile_details"), 0);
  await assert.rejects(save(ann, amy), /row-level security/);
});

test("ตรวจเบอร์ วันเกิด และตำแหน่งรูป", async () => {
  await assert.rejects(save(ann, ann, "12345"), /check constraint/);
  await assert.rejects(save(ann, ann, "0812345678", "2999-01-01"), /check constraint/);
  await save(ann, ann);
  await assert.rejects(as(ann, "update public.profile_details set photo_path = $1", [`${amy}/photo.jpg`]), /check constraint/);
  await assert.rejects(as(ann, "update public.profile_details set photo_path = null"), /not-null constraint/);
  assert.equal(await affected(ann, "update public.profile_details set photo_path = $1", [`${ann}/photo.jpg`]), 1);
});

test("สีบัตร: ค่าเริ่มต้นเขียว และรับเฉพาะ 7 สีที่กำหนด", async () => {
  assert.equal((await rows(amy, "select card_color from public.profile_details"))[0].card_color, "green");
  assert.equal(await affected(amy, "update public.profile_details set card_color = 'purple'"), 1);
  await assert.rejects(as(amy, "update public.profile_details set card_color = 'pink'"), /check constraint/);
});

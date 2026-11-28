// ทดสอบตัวดักข้อมูลมั่วในบัตร (ไฟล์ TypeScript ล้วน โหลดด้วย Node ได้ตรงๆ)
import { test } from "node:test";
import assert from "node:assert/strict";
import { isRealBirthDate, isRealName, isRealPhone, isRealSchool } from "../../src/lib/card-rules.ts";

test("เบอร์", () => {
  for (const ok of ["0649314222", "081-234-5679", "089 765 4321", "025671234"]) assert.ok(isRealPhone(ok), ok);
  for (const bad of ["0000000000", "0811111111", "0812345678", "0898765432", "0812121212", "1234567890", "081234", "0512345678x", "0111111111"]) assert.ok(!isRealPhone(bad), bad);
});
test("ชื่อ", () => {
  for (const ok of ["PUNYAPATH JIRATCHNONT", "ปุณยพัทธ์ จิรัชนนท์", "Ann-Marie O'Neil"]) assert.ok(isRealName(ok), ok);
  for (const bad of ["a", "aaaa", "กกกก", "John123", "!!!", "zz", "ab@cd"]) assert.ok(!isRealName(bad), bad);
});
test("โรงเรียน", () => {
  for (const ok of ["แย้มสอาดรังสิต", "โรงเรียนสวนกุหลาบวิทยาลัย", "Bangkok Patana School", "เตรียมอุดมศึกษา 2"]) assert.ok(isRealSchool(ok), ok);
  for (const bad of ["-", "aa", "1234", "ไม่มี", "test", "กกกกกก", "$$$$"]) assert.ok(!isRealSchool(bad), bad);
});
test("วันเกิด", () => {
  assert.ok(isRealBirthDate("2010-12-07"));
  assert.ok(!isRealBirthDate("2025-01-01"));
  assert.ok(!isRealBirthDate("1900-01-01"));
});

// ตรรกะเป้าหมาย/โปรเจกต์: ความคืบหน้ารวมขึ้นทุกชั้น สุขภาพ การเก็บถาวร และกันวนลูป
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTree, canNest, healthOf, statsOf, MAX_DEPTH } from "../../src/lib/plan.ts";

const goal = (id, parent_id = null, extra = {}) => ({ id, parent_id, archived: false, status: "doing", ...extra });
const project = (id, goal_id, extra = {}) => ({ id, goal_id, archived: false, status: "doing", ...extra });
const task = (id, project_id, done = false, extra = {}) => ({ id, project_id, done_at: done ? "2026-11-01T00:00:00Z" : null, due_date: null, deadline: null, is_blocked: false, ...extra });
const today = "2026-11-29";

const goals = [goal("a"), goal("b", "a"), goal("c", "b")];
const projects = [project("p1", "c"), project("p2", "a")];

test("งานเสร็จดันความคืบหน้าขึ้นถึงเป้าหมายหลัก", () => {
  const before = buildTree(goals, projects, [task("1", "p1"), task("2", "p2")]);
  assert.deepEqual([before.goalStats("a").done, before.goalStats("a").total], [0, 2]);
  const after = buildTree(goals, projects, [task("1", "p1", true), task("2", "p2"), task("3", null, true)]);
  for (const id of ["a", "b", "c"]) assert.equal(after.goalStats(id).done, 1, id);
  assert.equal(after.goalStats("a").total, 2); // งานโดด ๆ ไม่นับ
});

test("ย้ายงานข้ามโปรเจกต์แล้วตัวเลขย้ายตาม", () => {
  const t = buildTree(goals, projects, [task("1", "p2", true)]);
  assert.equal(t.goalStats("c").total, 0);
  assert.equal(t.projectStats("p2").total, 1);
});

test("เก็บถาวรแล้วงานข้างในกลายเป็นงานโดด ๆ และลูกเลื่อนขึ้นไปชั้นบน", () => {
  const t = buildTree([goal("a"), goal("b", "a", { archived: true }), goal("c", "b")], [project("p1", "b"), project("p2", "c", { archived: true })], [task("1", "p1"), task("2", "p2")]);
  assert.deepEqual(t.childGoals("a").map((g) => g.id), ["c"]);
  assert.deepEqual(t.projectsOf("a").map((p) => p.id), ["p1"]);
  assert.deepEqual(t.looseTasks().map((x) => x.id), ["2"]);
});

test("สุขภาพ: เกินกำหนด=ล่าช้า ติดขัด=เสี่ยง เจ้าของแก้ทับได้", () => {
  const late = statsOf([task("1", "p", false, { due_date: "2026-11-01" })], today);
  const stuck = statsOf([task("1", "p", false, { is_blocked: true })], today);
  const fine = statsOf([task("1", "p", true, { due_date: "2026-11-01", is_blocked: true })], today);
  assert.equal(healthOf(late, null, "doing", null, today), "late");
  assert.equal(healthOf(stuck, null, "doing", null, today), "risk");
  assert.equal(healthOf(fine, null, "doing", null, today), "normal");
  assert.equal(healthOf(stuck, "2026-11-01", "doing", null, today), "late");
  assert.equal(healthOf(late, null, "doing", "normal", today), "normal");
});

test("กันวนลูปและลึกไม่เกิน 4 ชั้น", () => {
  const chain = [goal("1"), goal("2", "1"), goal("3", "2"), goal("4", "3"), goal("x"), goal("y", "x")];
  assert.equal(MAX_DEPTH, 4);
  assert.equal(canNest(chain, "1", "3"), false); // วนลูป
  assert.equal(canNest(chain, "2", "2"), false);
  assert.equal(canNest(chain, null, "4"), false); // ชั้นที่ 5
  assert.equal(canNest(chain, "x", "3"), false); // x สูง 2 ชั้น รวมเป็น 5
  assert.equal(canNest(chain, "x", "2"), true);
});

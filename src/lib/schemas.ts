import { z } from "zod";
import { isRealBirthDate, isRealName, isRealPhone, isRealSchool } from "@/lib/card-rules";
import { GOAL_COLOR_KEYS } from "@/lib/calendar";
import { ERR } from "@/lib/th";

// กติกาฟอร์มชุดเดียว ใช้ตรวจทั้งในเบราว์เซอร์ (React Hook Form) และบนเซิร์ฟเวอร์ (Server Actions)
// ทุกช่องรับเป็นข้อความ (ตามที่ฟอร์มส่ง) แล้วแปลงเป็นชนิดจริงที่นี่

const blankToNull = (v: string | undefined) => (v === undefined || v === "" ? null : v);

const id = z.uuid({ error: ERR.invalid });
const optId = z.union([z.literal(""), z.uuid({ error: ERR.invalid })]).optional().transform(blankToNull);
const text = (max: number) => z.string().max(max, { error: ERR.tooLong(max) }).optional().transform((v) => (v ?? "").trim());
const required = (max: number, error: string) => z.string().trim().min(1, { error }).max(max, { error: ERR.tooLong(max) });
const date = z.iso.date({ error: ERR.pickDate });
const optDate = z.union([z.literal(""), date]).optional().transform(blankToNull);
const optTime = z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, { error: ERR.pickTime })]).optional().transform(blankToNull);
/** checkbox ได้ทั้ง boolean (จาก React Hook Form) และ "true"/"on" (จาก FormData) */
const flag = z.union([z.boolean(), z.string()]).optional().transform((v) => v === true || v === "true" || v === "on");
const name80 = required(80, ERR.needName);
/** รายการที่ฟอร์มส่งมาเป็นข้อความ JSON */
const jsonList = <T extends z.ZodType>(item: T, max: number) =>
  z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: ERR.invalid });
        return z.NEVER;
      }
    })
    .pipe(z.array(item, { error: ERR.invalid }).max(max, { error: ERR.invalid }));
const goalName = required(120, ERR.needGoalName);
const goalColor = z.enum(GOAL_COLOR_KEYS, { error: ERR.invalid });
const pointTitle = required(120, ERR.needPointTitle);
const topicTitle = required(200, ERR.needTopic);

const todoShape = {
  title: required(200, ERR.needTitle),
  details: text(2000),
  tag: text(40),
  due: optDate,
  deadline: optDate,
  priority: z.enum(["1", "2", "3", "4"]).transform(Number),
  labels: jsonList(z.string().trim().min(1).max(30), 10),
};

const planStatus = z.enum(["planning", "doing", "done", "cancelled"], { error: ERR.invalid });
const planHealth = z.enum(["", "normal", "risk", "late"], { error: ERR.invalid }).transform((v) => v || null);
const planShape = {
  name: required(120, ERR.needName),
  description: text(2000),
  ownerId: optId,
  targetDate: optDate,
  status: planStatus,
  health: planHealth,
};
const everyDays = z.coerce.number({ error: ERR.invalid }).int().min(1).max(90);

export const FORMS = {
  // ---------- เป้าหมาย / โปรเจกต์ ----------
  planGoalCreate: z.object({ id, teamId: id, parentId: optId, ...planShape }),
  planGoalSave: z.object({ id, parentId: optId, ...planShape }),
  planProjectCreate: z.object({ id, teamId: id, goalId: optId, every: everyDays, ...planShape, name: required(80, ERR.needName) }),
  planProjectSave: z.object({ id, goalId: optId, every: everyDays, ...planShape, name: required(80, ERR.needName) }),
  planComment: z.object({ teamId: id, entity: z.enum(["project", "goal"]), entityId: id, body: required(2000, ERR.needComment) }),
  planWatch: z.object({ entity: z.enum(["project", "goal"]), entityId: id, watching: flag }),
  planArchive: z.object({ id, archived: flag }),
  planTaskAdd: z.object({ id, teamId: id, projectId: id, title: required(200, ERR.needTitle), due: optDate }),
  planTaskMove: z.object({ id, projectId: optId }),
  planTaskDates: z.object({ id, dueDate: optDate, deadline: optDate }),
  planTaskMilestone: z.object({ id, milestoneId: optId }),
  planTaskBlocked: z.object({ id, blocked: flag }),
  planMilestoneAdd: z.object({ id, projectId: id, name: required(120, ERR.needName), due: optDate }),
  planMilestoneConvert: z.object({ id, newProjectId: id }),
  planUpdateAdd: z.object({
    id,
    projectId: id,
    body: required(2000, ERR.needComment),
    health: z.enum(["", "on_track", "at_risk", "off_track"]).optional().transform((v) => v || "on_track"),
  }),
  planUpdateEdit: z.object({
    id,
    body: required(2000, ERR.needComment),
    health: z.enum(["on_track", "at_risk", "off_track"]),
  }),
  planDepAdd: z.object({ id, teamId: id, blockerId: id, blockedId: id }),
  planDepRemove: z.object({ id }),
  savedViewCreate: z.object({
    teamId: id,
    name: required(60, ERR.needName),
    filters: z
      .string()
      .max(2000)
      .transform((v, ctx) => {
        try {
          const parsed = JSON.parse(v) as unknown;
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            ctx.addIssue({ code: "custom", message: ERR.invalid });
            return z.NEVER;
          }
          return parsed as Record<string, unknown>;
        } catch {
          ctx.addIssue({ code: "custom", message: ERR.invalid });
          return z.NEVER;
        }
      }),
    shared: flag,
  }),

  // ---------- งาน ----------
  createTask: z.object({
    title: required(300, ERR.needTitle),
    projectId: optId,
    ownerId: optId,
    parentId: optId,
    type: z.enum(["single", "split", "together", "checklist"]).optional().default("single"),
  }),
  updateTask: z.object({
    id,
    title: required(200, ERR.needTitle),
    description: text(5000),
    due_date: optDate,
    due_time: optTime,
    deadline: optDate,
    priority: z.enum(["1", "4"]).optional().default("4"),
    repeat: z.enum(["", "daily", "weekdays", "weekly", "monthly", "yearly"]).optional().transform((v) => v || null),
    labels: text(400),
    is_blocked: flag,
  }),
  taskId: z.object({ id }),
  sharedNote: z.object({ id, note: text(5000) }),
  status: z.object({ id, status: z.enum(["todo", "doing", "review", "done"]) }),
  assign: z.object({ id, ownerId: optId }),
  reviewer: z.object({ id, reviewerId: optId }),
  accept: z.object({ id, action: z.literal("accept") }),
  postpone: z.object({ id, action: z.literal("postpone"), date, reason: required(500, ERR.needReason) }),
  reject: z.object({ id, action: z.literal("reject"), reason: required(500, ERR.needRejectReason) }),
  acceptDate: z.object({ id, accept: z.literal("true") }),
  counter: z.object({ id, accept: z.literal("false"), date }),
  approve: z.object({ id, approve: z.literal("true"), note: text(500) }),
  changes: z.object({ id, approve: z.literal("false"), note: required(500, ERR.needChanges) }),
  participant: z.object({ id, userId: id, role: z.enum(["member", "helper", ""]) }),
  nudge: z.object({ id, message: required(200, ERR.needMessage) }),
  askHelp: z.object({ id, note: required(1000, ERR.needHelpNote), targetId: optId }),
  helpRequest: z.object({ id }),
  addItem: z.object({ id, title: required(200, ERR.needTitle) }),
  toggleItem: z.object({ itemId: id, done: flag }),
  removeItem: z.object({ itemId: id }),
  comment: z.object({ id, body: required(2000, ERR.needComment) }),
  watch: z.object({ id, watching: flag }),
  pollOption: z.object({ id, startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { error: ERR.pickDateTime }) }),
  vote: z.object({ optionId: id, voted: flag }),
  daily: z.object({
    teamId: id,
    yesterday: text(2000),
    today: text(2000),
    blockers: text(1000),
    away: flag,
    taggedTodoIds: z
      .string()
      .optional()
      .transform((v) => {
        if (!v) return [] as string[];
        try {
          const arr = JSON.parse(v) as unknown;
          if (!Array.isArray(arr)) return [] as string[];
          return arr
            .filter((x): x is string => typeof x === "string" && z.uuid().safeParse(x).success)
            .slice(0, 20);
        } catch {
          return [] as string[];
        }
      }),
  }),
  prefs: z
    .object({ quietStart: optTime, quietEnd: optTime })
    .catchall(z.union([z.boolean(), z.string()]))
    .refine((d) => Boolean(d.quietStart) === Boolean(d.quietEnd), {
      message: "กรุณาระบุทั้งเวลาเริ่มและเวลาสิ้นสุดของช่วงห้ามรบกวน",
    }),
  none: z.object({}),

  // ---------- ปฏิทินทีม ----------
  createGoal: z.object({ teamId: id, name: goalName, color: goalColor }),
  updateGoal: z.object({ id, name: goalName, color: goalColor }),
  createPoint: z.object({ teamId: id, title: pointTitle, date, goalName: text(120), color: goalColor }),
  updatePoint: z.object({ id, teamId: id, title: pointTitle, date, goalName: text(120), color: goalColor }),
  pointDone: z.object({ id, done: flag }),
  calendarId: z.object({ id }),
  createTodo: z.object({ id, teamId: id, ...todoShape, assignees: jsonList(z.uuid(), 100), items: jsonList(z.string().max(200), 50) }),
  updateTodo: z.object({ id, ...todoShape }),
  assignee: z.object({ id, userId: id }),
  createTopic: z.object({ teamId: id, month: date, title: topicTitle }),
  updateTopic: z.object({ id, title: topicTitle }),

  // ---------- ทีม ----------
  createTeam: z.object({ name: name80 }),
  createProject: z.object({ teamId: id, name: name80 }),
  archiveProject: z.object({ id, archived: flag }),
  teamId: z.object({ teamId: id }),
  setAdmin: z.object({ id, isAdmin: flag }),
  removeMember: z.object({ teamId: id, userId: id }),
  linkId: z.object({ id }),
  dailyTime: z.object({ teamId: id, dailyTime: z.string().regex(/^\d{2}:\d{2}$/, { error: ERR.pickTime }) }),
  join: z.object({ token: z.string().regex(/^[a-f0-9]{32}$/, { error: ERR.inviteDead }) }),
  // บัตรสมาชิก: บังคับกรอกทุกช่องรวมรูป
  profile: z.object({
    name: required(80, ERR.needName).refine(isRealName, { error: ERR.badName }),
    birthDate: z.iso.date({ error: ERR.needBirthDate }).refine(isRealBirthDate, { error: ERR.badBirthDate }),
    gender: z.enum(["male", "female", "other", "unspecified"], { error: ERR.needGender }),
    phone: z
      .string({ error: ERR.badPhone })
      .refine(isRealPhone, { error: ERR.badPhone })
      .transform((v) => v.replace(/[\s-]/g, "")),
    school: required(120, ERR.needSchool).refine(isRealSchool, { error: ERR.badSchool }),
    photo: z.literal("yes", { error: ERR.needPhoto }),
    cardColor: z.enum(["purple", "red", "green", "sky", "yellow", "navy", "orange"]),
    next: text(500),
  }),

  // ---------- เข้าสู่ระบบ ----------
  login: z.object({ email: z.email({ error: ERR.needEmail }), callbackUrl: text(500) }),
} as const;

export type FormName = keyof typeof FORMS;
export type FormValues<N extends FormName> = z.output<(typeof FORMS)[N]>;

/** อ่าน FormData ตาม schema ชื่อนั้น (ฝั่งเซิร์ฟเวอร์) */
export function parseForm<N extends FormName>(name: N, formData: FormData): { ok: true; data: FormValues<N> } | { ok: false; error: string } {
  const raw: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string" && !key.startsWith("$")) raw[key] = value;
  });
  const result = FORMS[name].safeParse(raw);
  if (result.success) return { ok: true, data: result.data as FormValues<N> };
  return { ok: false, error: result.error.issues[0]?.message ?? ERR.invalid };
}

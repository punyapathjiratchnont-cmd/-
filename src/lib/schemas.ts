import { z } from "zod";
import { isRealBirthDate, isRealName, isRealPhone, isRealSchool } from "@/lib/card-rules";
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

export const FORMS = {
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
  status: z.object({ id, status: z.enum(["todo", "doing", "review", "done"]) }),
  assign: z.object({ id, ownerId: optId }),
  reviewer: z.object({ id, reviewerId: optId }),
  accept: z.object({ id, action: z.literal("accept") }),
  postpone: z.object({ id, action: z.literal("postpone"), date, reason: required(500, ERR.needReason) }),
  reject: z.object({ id, action: z.literal("reject"), reason: required(500, ERR.needRejectReason) }),
  acceptDate: z.object({ id, accept: z.literal("true") }),
  counter: z.object({ id, accept: z.literal("false"), date }),
  approve: z.object({ id, approve: z.literal("true") }),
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
  daily: z.object({ teamId: id, yesterday: text(2000), today: text(2000), blockers: text(1000), away: flag }),
  prefs: z.object({ quietStart: optTime, quietEnd: optTime }).catchall(z.union([z.boolean(), z.string()])),
  none: z.object({}),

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
      .transform((v) => v.replace(/[s-]/g, "")),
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

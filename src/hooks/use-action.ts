"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/actions";
import { qk, type TaskData, type WorkData } from "@/lib/queries";
import { ACTION, MSG } from "@/lib/th";
import { showToast } from "@/lib/toast";
import type { TeamTask } from "@/lib/work";

export type ServerAction = (prev: FormState, formData: FormData) => Promise<FormState>;
export type Values = Record<string, string | boolean | null | undefined>;

export function toForm(values: Values) {
  const form = new FormData();
  for (const [k, v] of Object.entries(values)) if (v !== null && v !== undefined) form.set(k, String(v));
  return form;
}

/** แก้งานในแคชทันที (ทั้งรายการรวมและหน้ารายละเอียด) ก่อนเซิร์ฟเวอร์ตอบ */
export function patchTask(qc: QueryClient, id: string, patch: Partial<TeamTask>) {
  qc.setQueryData<WorkData>(qk.work, (d) => (d ? { ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) } : d));
  qc.setQueryData<TaskData>(qk.task(id), (d) => (d?.task ? { ...d, task: { ...d.task, ...patch } } : d));
}

export type Optimistic = (qc: QueryClient, values: Values) => void;

/**
 * เรียก Server Action ผ่าน TanStack Query
 * - กดแล้วเปลี่ยนทันที (optimistic) → ไม่สำเร็จย้อนกลับ + แถบแจ้งพร้อม "ลองใหม่"
 * - เน็ตหลุด: ลองซ้ำเอง (ตั้งใน QueryProvider) / สำเร็จ: ดึงข้อมูลใหม่ทุกชุด
 */
export function useAction(action: ServerAction, { optimistic, success, onDone }: { optimistic?: Optimistic; success?: string; onDone?: () => void } = {}) {
  const qc = useQueryClient();
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async (values: Values) => {
      const result = await action({}, toForm(values));
      if (result.error) throw new Error(result.error);
      return result;
    },
    onMutate: async (values) => {
      await qc.cancelQueries();
      const snapshot = qc.getQueriesData({});
      optimistic?.(qc, values);
      return { snapshot };
    },
    onError: (error, values, ctx) => {
      // action สั่งเปลี่ยนหน้า (redirect) = สำเร็จ ตัว router พาไปเอง ไม่ใช่ข้อผิดพลาด
      if (String((error as { digest?: unknown }).digest ?? "").startsWith("NEXT_REDIRECT")) return;
      ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data));
      showToast({
        text: error instanceof TypeError ? MSG.networkError : error.message,
        tone: "error",
        action: { label: ACTION.retry, run: () => mutation.mutate(values) },
      });
    },
    onSuccess: (result) => {
      const text = success ?? result.message;
      if (text) showToast({ text });
      onDone?.();
    },
    onSettled: () => {
      qc.invalidateQueries();
      // หน้าที่ยังเรนเดอร์ฝั่งเซิร์ฟเวอร์ (จัดการทีม ตั้งค่า) ต้องรีเฟรชด้วย
      router.refresh();
    },
  });
  return mutation;
}

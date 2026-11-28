"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/actions";
import { ACTION, MSG } from "@/lib/th";
import { showToast } from "@/lib/toast";

type ServerAction = (prev: FormState, formData: FormData) => Promise<FormState>;

export function toForm(values: Record<string, string | boolean | null | undefined>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(values)) if (v !== null && v !== undefined) form.set(k, String(v));
  return form;
}

/**
 * เรียก Server Action ผ่าน TanStack Query: เปลี่ยนหน้าจอทันที (onOptimistic) แล้วค่อยบันทึก
 * ไม่สำเร็จ → ย้อนกลับ (onRollback) + แถบแจ้งพร้อมปุ่ม "ลองใหม่"
 */
export function useAction(
  action: ServerAction,
  { onOptimistic, onRollback, success }: { onOptimistic?: () => void; onRollback?: () => void; success?: string } = {},
) {
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async (values: Record<string, string | boolean | null | undefined>) => {
      const result = await action({}, toForm(values));
      if (result.error) throw new Error(result.error);
      return result;
    },
    onMutate: () => onOptimistic?.(),
    onError: (error, values) => {
      onRollback?.();
      showToast({
        text: error instanceof TypeError ? MSG.networkError : error.message,
        tone: "error",
        action: { label: ACTION.retry, run: () => mutation.mutate(values) },
      });
    },
    onSuccess: (result) => {
      if (success || result.message) showToast({ text: success ?? result.message ?? "" });
      router.refresh();
    },
  });
  return mutation;
}

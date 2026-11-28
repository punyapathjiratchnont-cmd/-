"use client";

import { useActionState } from "react";
import { signInWithEmail, signInWithGoogle, type FormState } from "@/app/actions";
import { FormMessage } from "@/components/form-ui";
import { buttonClass, inputClass, secondaryButtonClass } from "@/components/ui-classes";

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signInWithEmail, {});

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">
          อีเมล
          <input type="email" name="email" required autoComplete="email" className={inputClass} />
        </label>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "กำลังส่ง…" : "ส่งลิงก์เข้าสู่ระบบ"}
        </button>
        <FormMessage state={state} />
      </form>
      <p className="text-center text-[13px] text-ink-2">หรือ</p>
      <form action={signInWithGoogle} className="flex flex-col">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <button type="submit" className={secondaryButtonClass}>
          เข้าสู่ระบบด้วย Google
        </button>
      </form>
    </div>
  );
}

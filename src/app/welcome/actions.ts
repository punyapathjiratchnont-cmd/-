"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { parseForm } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { ERR } from "@/lib/th";

export async function saveProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("profile", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const { error } = await (await createClient())
    .from("profiles")
    .update({ display_name: parsed.data.name, avatar_color: parsed.data.color, onboarded_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { error: error.code === "23514" ? ERR.needName : ERR.generic };
  redirect(safePath(parsed.data.next));
}

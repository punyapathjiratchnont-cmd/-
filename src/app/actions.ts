"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string };

/** URL ที่ให้ Supabase ส่งกลับมา — Supabase รับเฉพาะ URL ที่อยู่ในรายการ Redirect URLs */
async function callbackUrl(next: string): Promise<string> {
  const origin = (await headers()).get("origin");
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return { error: "ใส่อีเมลให้ถูกต้องก่อนนะ" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: await callbackUrl(safePath(formData.get("callbackUrl"))) },
  });
  if (error) {
    return { error: error.status === 429 ? "ส่งบ่อยเกินไป รอสักครู่แล้วลองใหม่" : "ส่งลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
  return { message: `ส่งลิงก์ไปที่ ${email} แล้ว เปิดลิงก์ด้วยเบราว์เซอร์นี้นะ` };
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: await callbackUrl(safePath(formData.get("callbackUrl"))) },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

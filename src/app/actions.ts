"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safePath } from "@/lib/safe-path";
import { parseForm } from "@/lib/schemas";
import { ERR, MSG } from "@/lib/th";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string };

/** URL ที่ให้ Supabase ส่งกลับมา — Supabase รับเฉพาะ URL ที่อยู่ในรายการ Redirect URLs */
async function callbackUrl(next: string): Promise<string> {
  const envSite = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (envSite) return `${envSite}/auth/callback?next=${encodeURIComponent(next)}`;
  const h = await headers();
  const origin = h.get("origin");
  if (origin && origin !== "null") return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("login", formData);
  if (!parsed.ok) return { error: parsed.error };
  const email = parsed.data.email.toLowerCase();
  const displayName = String(formData.get("name") ?? "").trim().slice(0, 80);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: await callbackUrl(safePath(parsed.data.callbackUrl)),
      ...(displayName ? { data: { full_name: displayName } } : {}),
    },
  });
  if (error) return { error: error.status === 429 ? ERR.rateLimited : ERR.sendFailed };
  return { message: MSG.loginLinkSent(email) };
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
  redirect("/login");
}

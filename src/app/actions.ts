"use server";

import { signIn, signOut } from "@/auth";

export async function signInWithGoogle(formData: FormData) {
  const raw = String(formData.get("callbackUrl") ?? "/calendar");
  // กัน open-redirect: อนุญาตเฉพาะ path ภายในเว็บ
  const redirectTo = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/calendar";
  await signIn("google", { redirectTo });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

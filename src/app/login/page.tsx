import { DuckLoading } from "@/components/duck-loading";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { getOptionalUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { PAGE, TEXT } from "@/lib/th";

export const metadata = { title: `${PAGE.login.title} | Calender` };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="fixed inset-0 z-40 flex min-h-dvh w-full flex-col overflow-y-auto bg-[#FCF8ED]">
      <Suspense fallback={<DuckLoading />}>
        <Login searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

// อ่าน cookie/searchParams ตอน request จึงต้องอยู่ใต้ <Suspense>
async function Login({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { callbackUrl, error } = await searchParams;
  const target = safePath(callbackUrl);
  // ล็อคอินอยู่แล้ว ไม่ต้องเห็นหน้านี้
  if (await getOptionalUser()) redirect(target);
  if (!AUTH_ENABLED) {
    return (
      <p className="max-w-sm rounded-2xl border border-line bg-surface p-5 text-center text-sm text-ink-2">
        {TEXT.noSupabase}
      </p>
    );
  }

  const errorText = error ? (error === "google" ? TEXT.loginGoogleError : TEXT.loginLinkError) : undefined;
  return <LoginForm callbackUrl={target} initialError={errorText} />;
}

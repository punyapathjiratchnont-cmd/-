import { Suspense } from "react";
import { redirect } from "next/navigation";
import { signInWithGoogle } from "@/app/actions";
import { getOptionalUser } from "@/lib/auth";

export const metadata = { title: "เข้าสู่ระบบ | Calender" };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-24">
      <h1 className="text-2xl font-semibold tracking-tight">เข้าสู่ระบบ</h1>
      <Suspense fallback={<div className="h-12 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />}>
        <LoginForm searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

// อ่าน cookie/searchParams ตอน request จึงต้องอยู่ใต้ <Suspense>
async function LoginForm({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { callbackUrl } = await searchParams;
  const target = typeof callbackUrl === "string" ? callbackUrl : "/dashboard";

  // ล็อคอินอยู่แล้ว ไม่ต้องเห็นหน้านี้
  if (await getOptionalUser()) redirect(target.startsWith("/") ? target : "/dashboard");

  return (
    <form action={signInWithGoogle} className="flex flex-col gap-3">
      <input type="hidden" name="callbackUrl" value={target} />
      <button
        type="submit"
        className="flex h-12 items-center justify-center gap-3 rounded-full border border-black/15 bg-white px-5 font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-white/20"
      >
        <GoogleIcon />
        เข้าสู่ระบบด้วย Google
      </button>
    </form>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.1 5.5c4.2-3.9 6.6-9.6 6.6-16.9z" />
      <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.6 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

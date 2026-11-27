import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getOptionalUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { AUTH_ENABLED } from "@/lib/supabase/config";

export const metadata = { title: "เข้าสู่ระบบ | Calender" };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-[18px] px-5 py-16">
      <h1 className="text-[30px] font-bold leading-[44px]">เข้าสู่ระบบ</h1>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-subtle" />}>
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
    return <p>ยังไม่ได้ตั้งค่า Supabase ใส่ NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ใน .env.local ก่อน</p>;
  }

  return (
    <>
      {error ? (
        <p role="alert" className="text-[13px] font-medium text-danger">
          {error === "google" ? "เข้าด้วย Google ไม่สำเร็จ ลองใช้อีเมลแทน" : "ลิงก์ใช้ไม่ได้หรือหมดอายุ ขอลิงก์ใหม่อีกครั้ง"}
        </p>
      ) : null}
      <LoginForm callbackUrl={target} />
    </>
  );
}

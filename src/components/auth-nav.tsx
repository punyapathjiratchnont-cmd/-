import Image from "next/image";
import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { getOptionalUser } from "@/lib/auth";

/** อ่าน session ตอน request → ต้องครอบด้วย <Suspense> เสมอ (ดู layout.tsx) */
export async function AuthNav() {
  const user = await getOptionalUser();

  if (!user) {
    return (
      <Link
        href="/login"
        className="rounded-full bg-foreground px-4 py-1.5 text-sm font-medium text-background transition-opacity hover:opacity-80"
      >
        เข้าสู่ระบบ
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Link href="/dashboard" className="text-sm font-medium hover:underline">
        แดชบอร์ด
      </Link>
      {user.image ? (
        <Image
          src={user.image}
          alt={user.name}
          width={28}
          height={28}
          className="rounded-full"
        />
      ) : null}
      <form action={signOutAction}>
        <button
          type="submit"
          className="rounded-full border border-black/15 px-3 py-1 text-sm transition-colors hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
        >
          ออกจากระบบ
        </button>
      </form>
    </div>
  );
}

export function AuthNavFallback() {
  return <div className="h-8 w-24 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />;
}

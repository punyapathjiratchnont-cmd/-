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
        className="font-label rounded-full bg-indigo px-5 py-2 text-sm uppercase tracking-wide text-cream transition-opacity hover:opacity-85"
      >
        เข้าสู่ระบบ
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <Link href="/dashboard" className="font-label text-sm uppercase tracking-wide hover:underline">
        แดชบอร์ด
      </Link>
      {user.image ? (
        <Image
          src={user.image}
          alt={user.name}
          width={32}
          height={32}
          className="rounded-full border-2 border-indigo"
        />
      ) : null}
      <form action={signOutAction}>
        <button
          type="submit"
          className="font-label rounded-full border-2 border-indigo px-4 py-1.5 text-sm uppercase tracking-wide transition-colors hover:bg-indigo hover:text-cream"
        >
          ออกจากระบบ
        </button>
      </form>
    </div>
  );
}

export function AuthNavFallback() {
  return <div className="h-9 w-28 animate-pulse rounded-full bg-indigo/15" />;
}

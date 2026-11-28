import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { getOptionalUser } from "@/lib/auth";
import { ACTION } from "@/lib/th";

/** อ่าน session ตอน request → ต้องครอบด้วย <Suspense> เสมอ (ดู layout.tsx) */
export async function AuthNav() {
  const user = await getOptionalUser();

  if (!user) {
    return (
      <Link
        href="/login"
        className="block rounded-[10px] bg-brand px-4 py-2 text-center text-sm font-semibold text-white hover:opacity-90"
      >
        {ACTION.login}
      </Link>
    );
  }

  return (
    <form action={signOutAction}>
      <button
        type="submit"
        title={user.email}
        className="w-full rounded-[10px] bg-subtle px-4 py-2 text-sm font-semibold hover:opacity-80"
      >
        {ACTION.logout}
      </button>
    </form>
  );
}

export function AuthNavFallback() {
  return <div className="h-9 w-28 animate-pulse rounded-[10px] bg-subtle" />;
}

import { signOutAction } from "@/app/actions";
import { AppClient } from "@/components/app-client";
import { MainNav } from "@/components/main-nav";
import { Button } from "@/components/ui/button";
import { getOptionalUser } from "@/lib/auth";
import { fetchUnread } from "@/lib/queries";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ACTION } from "@/lib/th";

/** แถบเมนูของแอป (เฉพาะคนที่ล็อกอินแล้ว) — อ่าน session ตอน request จึงต้องครอบด้วย <Suspense> */
export async function NavLoader() {
  const user = AUTH_ENABLED ? await getOptionalUser() : null;
  const unread = user ? await fetchUnread(await createClient(), user.id) : 0;
  return (
    <>
      {user ? (
        <aside className="flex shrink-0 items-center justify-end gap-5 px-5 py-3 sm:sticky sm:top-0 sm:h-dvh sm:w-[232px] sm:flex-col sm:items-stretch sm:justify-start sm:border-r sm:border-line sm:bg-surface sm:px-4 sm:py-6">
          <MainNav unread={unread} />
          <form action={signOutAction} className="sm:mt-auto">
            <Button type="submit" variant="secondary" size="sm" className="w-full" title={user.email}>
              {ACTION.logout}
            </Button>
          </form>
        </aside>
      ) : null}
      <AppClient unread={unread} userId={user?.id ?? null} />
    </>
  );
}

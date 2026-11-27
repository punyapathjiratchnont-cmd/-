import { AppClient } from "@/components/app-client";
import { MainNav } from "@/components/main-nav";
import { getOptionalUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { unreadCount } from "@/lib/work-data";

/** อ่าน session ตอน request → ต้องครอบด้วย <Suspense> (ดู layout.tsx) */
export async function NavLoader() {
  const user = AUTH_ENABLED ? await getOptionalUser() : null;
  const unread = user ? await unreadCount(user.id) : 0;
  return (
    <>
      <MainNav unread={unread} signedIn={Boolean(user)} />
      <AppClient unread={unread} userId={user?.id ?? null} />
    </>
  );
}

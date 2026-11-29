import { AppClient } from "@/components/app-client";
import { ModeBar } from "@/components/mode-bar";
import { getOptionalUser } from "@/lib/auth";
import { fetchUnread } from "@/lib/queries";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/** แถบเลือกโหมด + งานเบื้องหลังของคนที่ล็อกอิน — อ่าน session ตอน request จึงต้องครอบด้วย <Suspense> */
export async function NavLoader() {
  const user = AUTH_ENABLED ? await getOptionalUser() : null;
  const unread = user ? await fetchUnread(await createClient(), user.id) : 0;
  return (
    <>
      {user ? <ModeBar /> : null}
      <AppClient unread={unread} userId={user?.id ?? null} />
    </>
  );
}

import { ProfileLauncher } from "@/components/profile-launcher";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/** ปุ่มโปรไฟล์มุมขวาบน ใช้ทุกหน้าโหมด — ครอบด้วย <Suspense> */
export async function ProfileGate({ next }: { next: string }) {
  if (!AUTH_ENABLED) return null;
  const user = await requireProfile(next);
  const supabase = await createClient();
  const [profile, details] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_color").eq("id", user.id).single(),
    supabase.from("profile_details").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  const d = details.data as
    | {
        birth_date?: string;
        gender?: string;
        phone?: string;
        school?: string;
        photo_path?: string;
        card_color?: string;
        life_goal?: string | null;
      }
    | null;

  const photo = d?.photo_path
    ? (await supabase.storage.from("id-photos").createSignedUrl(d.photo_path, 3600)).data?.signedUrl
    : undefined;

  return (
    <ProfileLauncher
      userId={user.id}
      email={user.email}
      photoUrl={photo}
      initialLifeGoal={d?.life_goal ?? ""}
      defaults={{
        name: profile.data?.display_name ?? "",
        birthDate: d?.birth_date ?? "",
        gender: d?.gender ?? "",
        phone: d?.phone ?? "",
        school: d?.school ?? "",
        photo: photo ? "yes" : "",
        cardColor: d?.card_color ?? "green",
      }}
    />
  );
}

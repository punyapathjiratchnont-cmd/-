import type { ReactNode } from "react";

/** กรอบ indigo รอบ "กระดาษ" cream — ใช้ร่วมกันทั้งหน้าปฏิทินและหน้างาน */
export function Paper({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col bg-indigo p-3 sm:p-5">
      <div className="flex-1 bg-cream px-4 py-8 sm:px-12 sm:py-14">{children}</div>
    </main>
  );
}

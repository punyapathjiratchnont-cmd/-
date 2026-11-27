import type { ReactNode } from "react";

/** พื้นที่เนื้อหาของหน้า ระยะขอบตาม Figma */
export function Paper({ children }: { children: ReactNode }) {
  return <main className="flex flex-1 flex-col px-5 py-4 sm:px-7 sm:py-6">{children}</main>;
}

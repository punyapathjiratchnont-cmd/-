"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

/** TanStack Query: ลองใหม่อัตโนมัติเมื่อเน็ตหลุด และรอส่งต่อเมื่อกลับมาออนไลน์ */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000 },
          // ข้อผิดพลาดจากกติกา (เช่น มีคนหยิบไปแล้ว) ไม่ลองซ้ำ ลองซ้ำเฉพาะปัญหาเครือข่าย
          mutations: { retry: (count, error) => count < 2 && error instanceof TypeError, networkMode: "online" },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

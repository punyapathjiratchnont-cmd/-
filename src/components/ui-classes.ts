// คลาสปุ่มและช่องกรอก (ใช้ได้ทั้ง server และ client component) — ดึงจาก shadcn/ui ที่ผูกกับโทเคน Figma
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const inputClass =
  "min-h-11 w-full min-w-0 rounded-[12px] border border-input bg-surface px-3 text-[15px] font-normal outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50";
export const buttonClass = buttonVariants();
export const secondaryButtonClass = buttonVariants({ variant: "secondary" });
export const dangerButtonClass = cn(buttonVariants({ variant: "secondary" }), "text-destructive");
export const smallButtonClass = buttonVariants({ variant: "secondary", size: "sm" });

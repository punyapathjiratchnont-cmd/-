import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** รวมคลาส Tailwind โดยคลาสหลังชนะคลาสก่อน (ใช้กับชิ้นส่วน shadcn/ui) */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

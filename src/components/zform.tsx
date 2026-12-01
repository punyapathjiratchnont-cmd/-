"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { VariantProps } from "class-variance-authority";
import { useForm, type Resolver } from "react-hook-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { useAction, type Optimistic, type ServerAction, type Values } from "@/hooks/use-action";
import { FORMS, type FormName } from "@/lib/schemas";
import { cn } from "@/lib/utils";

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "email" | "date" | "time" | "datetime-local" | "textarea" | "select" | "checkbox" | "radio";
  placeholder?: string;
  options?: { value: string; label: string; className?: string }[];
  /** ซ่อนป้ายชื่อ (ยังอ่านได้ด้วยโปรแกรมอ่านหน้าจอ) */
  hideLabel?: boolean;
  rows?: number;
  hint?: string;
  className?: string;
  maxLength?: number;
  min?: string;
};

/**
 * ฟอร์มกลางของทั้งแอป: React Hook Form + กติกา Zod ชุดเดียวกับเซิร์ฟเวอร์ (src/lib/schemas.ts)
 * ส่งผ่าน TanStack Query (เปลี่ยนทันที / ลองใหม่ / ย้อนกลับ) — ใช้ได้จากทั้ง server และ client component
 */
export function ZForm({
  schema,
  action,
  fields,
  submit,
  hidden = {},
  defaults = {},
  layout = "stack",
  variant,
  confirm,
  success,
  reset = false,
  optimistic,
  className,
  onDone,
}: {
  schema: FormName;
  action: ServerAction;
  fields: FieldSpec[];
  submit: string;
  hidden?: Values;
  defaults?: Values;
  layout?: "stack" | "inline" | "grid";
  variant?: VariantProps<typeof buttonVariants>["variant"];
  confirm?: string;
  success?: string;
  /** ล้างช่องหลังส่งสำเร็จ (เช่น คอมเมนต์ งานใหม่) */
  reset?: boolean;
  optimistic?: Optimistic;
  className?: string;
  onDone?: () => void;
}) {
  // ตรวจทั้งค่าที่กรอกและค่าซ่อน ด้วย schema เดียวกับที่เซิร์ฟเวอร์ใช้
  const zod = zodResolver(FORMS[schema] as never) as unknown as Resolver<Values>;
  const resolver: Resolver<Values> = (values, ctx, opts) => zod({ ...hidden, ...values }, ctx, opts);
  const form = useForm<Values>({ resolver, defaultValues: defaults });
  const mutation = useAction(action, {
    optimistic,
    success,
    onDone: () => {
      // reset({}) ไม่ล้างช่องจริง ต้องระบุค่าว่างของทุกช่อง
      if (reset) form.reset(Object.fromEntries(fields.map((f) => [f.name, defaults[f.name] ?? (f.type === "checkbox" ? false : "")])));
      onDone?.();
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    if (confirm && !window.confirm(confirm)) return;
    mutation.mutate({ ...values, ...hidden });
  });

  const box = {
    stack: "flex flex-col gap-3",
    inline: "flex flex-col gap-2 sm:flex-row sm:items-start",
    grid: "grid gap-3 sm:grid-cols-2",
  }[layout];

  return (
    <form onSubmit={onSubmit} className={cn(box, className)} noValidate>
      {fields.map((f) => {
        const error = form.formState.errors[f.name]?.message as string | undefined;
        const id = `zf-${schema}-${f.name}`;
        const common = { id, "aria-invalid": Boolean(error), ...form.register(f.name) };
        const label = (
          <span className={f.hideLabel ? "sr-only" : "text-[13px] font-medium text-ink-2"}>{f.label}</span>
        );
        let control;
        if (f.type === "textarea") {
          control = <textarea {...common} rows={f.rows ?? 3} maxLength={f.maxLength} placeholder={f.placeholder} className={cn(inputClass, "py-2")} />;
        } else if (f.type === "select") {
          control = (
            <select {...common} className={inputClass}>
              {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          );
        } else if (f.type === "checkbox") {
          return (
            <label key={f.name} htmlFor={id} className={cn("flex min-h-11 items-center justify-between gap-3 text-sm font-medium", f.className)}>
              {f.label}
              <input type="checkbox" {...common} className="size-5 accent-brand" />
            </label>
          );
        } else if (f.type === "radio") {
          return (
            <fieldset key={f.name} className={cn("flex flex-wrap gap-2", f.className)}>
              <legend className="sr-only">{f.label}</legend>
              {f.options?.map((o) => (
                <label key={o.value} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold", o.className)}>
                  <input type="radio" value={o.value} {...form.register(f.name)} className="accent-brand" />
                  {o.label}
                </label>
              ))}
            </fieldset>
          );
        } else {
          control = <input {...common} type={f.type ?? "text"} min={f.min} maxLength={f.maxLength} placeholder={f.placeholder} className={inputClass} />;
        }
        return (
          <label key={f.name} htmlFor={id} className={cn("flex min-w-0 flex-col gap-1", layout === "inline" && "sm:flex-1", f.className)}>
            {label}
            {control}
            {f.hint ? <span className="text-[13px] text-ink-2">{f.hint}</span> : null}
            {error ? <span role="alert" className="text-[13px] font-medium text-danger">{error}</span> : null}
          </label>
        );
      })}
      <Button type="submit" variant={variant} disabled={mutation.isPending} className={cn("shrink-0", layout === "grid" && "sm:col-span-2")}>
        {submit}
      </Button>
    </form>
  );
}

/** ปุ่มที่เรียกคำสั่งเดียว (ไม่มีช่องกรอก) เช่น รับงาน ติ๊ก ลบ */
export function ActionButton({
  action,
  values,
  children,
  variant = "default",
  size = "default",
  className,
  confirm,
  success,
  optimistic,
  label,
  pressed,
}: {
  action: ServerAction;
  values: Values;
  children: React.ReactNode;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  className?: string;
  confirm?: string;
  success?: string;
  optimistic?: Optimistic;
  label?: string;
  pressed?: boolean;
}) {
  const mutation = useAction(action, { optimistic, success });
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      aria-label={label}
      aria-pressed={pressed}
      disabled={mutation.isPending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        mutation.mutate(values);
      }}
    >
      {children}
    </Button>
  );
}

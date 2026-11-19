"use client";

import { useRef, useState } from "react";

export type Option<T extends string | number> = { value: T; label: string };

const SIZES = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-3 py-2",
};

/** dropdown แทน <select> ของเบราว์เซอร์ — ใช้สี/ฟอนต์ของแอป รองรับคีย์บอร์ด (↑ ↓ Esc) */
export function Dropdown<T extends string | number>({
  value,
  options,
  onChange,
  label,
  size = "sm",
  className = "",
}: {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  label: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.value === value);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      className={`relative ${className}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault(); // ไม่ให้ Esc ไปปิด <dialog> ที่ครอบอยู่
          close();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? ""}`}
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border-2 border-indigo bg-transparent text-left transition-colors hover:bg-cream-dark ${SIZES[size]}`}
      >
        <span className="truncate">{current?.label}</span>
        <Chevron open={open} />
      </button>

      {open ? (
        <>
          {/* พื้นโปร่งใสจับการคลิกนอกกรอบเพื่อปิด */}
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <ul
            role="listbox"
            aria-label={label}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
              const i = items.indexOf(document.activeElement as HTMLButtonElement);
              const next = e.key === "ArrowDown" ? i + 1 : i - 1;
              items[(next + items.length) % items.length]?.focus();
            }}
            className="absolute left-0 z-50 mt-1 max-h-64 w-max min-w-full max-w-[80vw] overflow-y-auto rounded-xl border-2 border-indigo bg-cream p-1 shadow-lg"
          >
            {options.map((o) => {
              const selected = o.value === value;
              return (
                <li key={o.value} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    autoFocus={selected}
                    onClick={() => {
                      onChange(o.value);
                      close();
                    }}
                    className={`flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-cream-dark focus-visible:bg-cream-dark ${
                      selected ? "font-semibold" : ""
                    }`}
                  >
                    <span>{o.label}</span>
                    {selected ? <span aria-hidden="true">✓</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}

export function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
      aria-hidden="true"
    >
      <path d="M2 4.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

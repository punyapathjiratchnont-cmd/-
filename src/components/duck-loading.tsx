import { cn } from "@/lib/utils";

/** หน้าโหลด: เป็ดเดินเตาะแตะ + "Loading..." (ท่าเดินอยู่ใน globals.css กลุ่ม .walkduck*) */
export function DuckLoading({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="กำลังโหลด" className={cn("flex min-h-[60dvh] w-full flex-col items-center justify-center gap-6", className)}>
      <svg viewBox="0 0 160 200" aria-hidden="true" className="walkduck h-40 w-32 overflow-visible">
        <ellipse className="walkduck-shadow" cx="88" cy="186" rx="42" ry="9" />
        <g className="walkduck-foot">
          <path className="walkduck-leg" d="M66 150 L66 176" />
          <path className="walkduck-orange" d="M66 170 L48 184 Q58 182 62 188 Q68 182 72 187 Q74 181 82 183 Z" />
        </g>
        <g className="walkduck-foot walkduck-foot-right">
          <path className="walkduck-leg" d="M96 148 L100 172" />
          <path className="walkduck-orange" d="M100 168 L88 182 Q96 180 100 185 Q105 179 110 183 Q111 177 118 178 Z" />
        </g>
        <g className="walkduck-body">
          {/* หัว คอ และลำตัวเป็นเส้นเดียว */}
          <path
            className="walkduck-white"
            d="M58 40 C58 18 70 8 84 8 C100 8 110 20 110 36 C110 52 104 60 108 74 C114 92 126 106 122 128 C118 150 100 160 80 160 C56 160 38 146 38 124 C38 106 46 96 54 84 C60 75 61 66 59 58 C58 52 58 46 58 40 Z"
          />
          {/* ปีกสองข้าง */}
          <path className="walkduck-line" d="M55 84 C44 94 34 108 38 122 C40 128 44 128 48 126 M46 100 C44 110 46 116 52 120" />
          <path className="walkduck-line" d="M112 92 C122 100 128 114 124 130 C122 134 119 134 117 131" />
          <circle className="walkduck-eye" cx="72" cy="30" r="3.2" />
          <circle className="walkduck-eye" cx="98" cy="30" r="3.2" />
          {/* ปาก */}
          <path className="walkduck-beak" d="M68 44 C74 40 78 34 85 34 C92 34 96 40 106 42 C100 54 90 56 84 55 C76 55 70 50 68 44 Z" />
          <path className="walkduck-line" d="M70 45 C80 50 94 48 104 43" />
        </g>
      </svg>
      <p aria-hidden="true" className="text-2xl font-bold text-ink">
        Loading<span className="walkduck-dot">.</span>
        <span className="walkduck-dot">.</span>
        <span className="walkduck-dot">.</span>
      </p>
    </div>
  );
}

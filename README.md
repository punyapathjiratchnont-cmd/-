# Calender

Next.js 16 (App Router, TypeScript, Tailwind v4) + ล็อคอินด้วย Google (Auth.js v5) พร้อม deploy บน Vercel

## โครงสร้างสำคัญ

| ไฟล์ | หน้าที่ |
| --- | --- |
| `src/auth.ts` | ตั้งค่า Auth.js + Google provider (JWT session ไม่ต้องมี DB) |
| `src/app/api/auth/[...nextauth]/route.ts` | endpoint ของ Auth.js (callback ของ Google ชี้มาที่นี่) |
| `src/proxy.ts` | ด่านแรก: เด้งไป `/login` ถ้าเข้า `/calendar` โดยไม่ล็อคอิน (Next 16 เรียก middleware ว่า proxy) |
| `src/lib/auth.ts` | `getOptionalUser()` / `getCurrentUser()` — ตรวจสิทธิ์จริงฝั่ง server |
| `src/app/actions.ts` | Server Actions: sign in / sign out |
| `src/app/login`, `src/app/calendar` | หน้า login และหน้าปฏิทิน (ต้องล็อคอิน) |
| `src/app/tasks`, `src/components/tasks-app.tsx` | ระบบ to-do list แบบ Todoist: Inbox / Today / Upcoming / Completed / Projects |
| `src/hooks/use-tasks.ts`, `src/lib/tasks.ts` | ข้อมูลงาน (เก็บใน localStorage) + ตัวแยกคำสั่งลัด `tomorrow p1 #โปรเจกต์` |
| `src/lib/auth-config.ts` | สวิตช์เปิด/ปิดระบบล็อคอิน (`AUTH_ENABLED`) |
| `src/components/task-detail.tsx` | หน้ารายละเอียดงานแบบ Todoist: งานย่อย วัน/เวลา/แจ้งเตือน/ทำซ้ำ/เดดไลน์/ป้ายกำกับ แนบรูป |
| `src/lib/image-store.ts`, `src/lib/backup.ts` | เก็บรูปใน IndexedDB + สำรอง/กู้คืนข้อมูลทั้งหมดเป็นไฟล์ JSON (หน้าตั้งค่า) |
| `src/app/settings`, `src/lib/i18n.ts` | ตั้งค่าภาษา (ไทย/English) และธีม (กลางวัน/กลางคืน/อัตโนมัติ) |
| `src/app/manifest.ts`, `src/app/icons/[size]` | ติดตั้งเว็บเป็นแอป (PWA) + ไอคอน |


> งานที่มีวันครบกำหนดจะแสดงในช่องวันของปฏิทิน และติ๊กเสร็จ/เพิ่ม/ลบจากหน้าต่างวันได้ (ข้อมูลชุดเดียวกับหน้า /tasks)

> โปรเจกต์เปิด `cacheComponents` ไว้ — โค้ดที่อ่าน session ต้องอยู่ใต้ `<Suspense>` (ดูตัวอย่างใน `layout.tsx`, `calendar/page.tsx`)

## ข้อควรรู้เรื่องข้อมูล

ข้อมูลทั้งหมด (งาน โน้ต รูป การตั้งค่า) เก็บในเบราว์เซอร์ของแต่ละเครื่อง ยังไม่มีฐานข้อมูลกลาง ดังนั้น:
- เปลี่ยนเครื่อง/เบราว์เซอร์ หรือล้างข้อมูลเบราว์เซอร์ → ข้อมูลหาย ให้กด **ดาวน์โหลดไฟล์สำรอง** ที่หน้า `/settings` เก็บไว้เป็นระยะ แล้วกู้คืนด้วยไฟล์เดียวกัน
- การแจ้งเตือนงานทำงานเฉพาะตอนเปิดเว็บค้างไว้
- ติดตั้งเป็นแอป: มือถือ → เมนูเบราว์เซอร์ → "เพิ่มลงหน้าจอหลัก" / คอม → ไอคอนติดตั้งที่แถบที่อยู่

## 1) เริ่ม dev ในเครื่อง

```bash
npm install
npm run dev
```

เปิด http://localhost:3000 — ไฟล์ `.env.local` ถูกสร้างไว้แล้วพร้อม `AUTH_SECRET` แต่ต้องใส่ `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` ก่อนปุ่ม Google ถึงจะใช้ได้ (ขั้นตอนที่ 2)

## 2) สร้าง Google OAuth credentials

1. ไปที่ https://console.cloud.google.com/ → สร้างโปรเจกต์ (หรือเลือกอันเดิม)
2. **APIs & Services → OAuth consent screen**: เลือก External, ใส่ชื่อแอปและอีเมล, เพิ่ม scope `email`, `profile`, `openid`
   - ระหว่างสถานะ *Testing* ต้องเพิ่มอีเมลที่จะทดสอบใน **Test users**
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → ชนิด **Web application**
4. **Authorized JavaScript origins**
   - `http://localhost:3000`
   - `https://<โดเมน-vercel-ของคุณ>` (เพิ่มหลัง deploy)
5. **Authorized redirect URIs**
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<โดเมน-vercel-ของคุณ>/api/auth/callback/google`
6. คัดลอก Client ID / Client secret ไปใส่ใน `.env.local`:

```
AUTH_GOOGLE_ID=xxxxxxxx.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=GOCSPX-xxxxxxxx
```

> Google ไม่รองรับ wildcard ใน redirect URI — URL ของ *preview deployment* บน Vercel ที่เปลี่ยนทุกครั้งจึงล็อคอินไม่ได้ ใช้ได้เฉพาะโดเมนหลัก (production / โดเมนที่ตั้งเอง)

## 3) Deploy บน Vercel

1. Push โค้ดขึ้น GitHub (หรือ GitLab/Bitbucket)
   ```bash
   git add -A && git commit -m "Initial commit"
   git branch -M main
   git remote add origin <repo-url>
   git push -u origin main
   ```
2. https://vercel.com/new → Import repo → Framework จะถูกตรวจเป็น Next.js อัตโนมัติ (ไม่ต้องตั้ง build command)
3. **Environment Variables** (Production + Preview ตามต้องการ):

   | ชื่อ | ค่า |
   | --- | --- |
   | `AUTH_SECRET` | สร้างค่าใหม่สำหรับ production: `npx auth secret` หรือ `openssl rand -base64 32` (อย่าใช้ซ้ำกับ `.env.local`) |
   | `AUTH_GOOGLE_ID` | Client ID จากข้อ 2 |
   | `AUTH_GOOGLE_SECRET` | Client secret จากข้อ 2 |

   ไม่ต้องตั้ง `AUTH_URL` — `trustHost: true` ทำให้ Auth.js ใช้โดเมนที่ Vercel ส่งมาเอง
4. กด Deploy แล้วนำ URL ที่ได้ไปเพิ่มใน Google Console (ข้อ 2 → origins + redirect URI) จากนั้นลองล็อคอินที่ `https://<โดเมน>/login`

หรือใช้ CLI: `npm i -g vercel` → `vercel link` → `vercel env add AUTH_SECRET` (ทำซ้ำสำหรับตัวแปรอื่น) → `vercel --prod`

## คำสั่งที่ใช้บ่อย

```bash
npm run dev      # dev server
npm run lint     # ESLint
npm run build    # production build (ลองก่อน push)
npm start        # รัน build ที่ได้
```

## ขั้นต่อไปที่แนะนำ

- ต้องเก็บข้อมูลผู้ใช้/ปฏิทิน → ต่อฐานข้อมูล (เช่น Neon Postgres จาก Vercel Marketplace + Drizzle/Prisma) แล้วใช้ `session.user.email` หรือ `id` เป็นคีย์
- จำกัดให้เฉพาะบางโดเมนอีเมลล็อคอินได้ → เพิ่ม `callbacks.signIn` ใน `src/auth.ts`
- อยากอ่านปฏิทิน Google ของผู้ใช้ → ต้องขอ scope `calendar.readonly` ใน provider และเปิด Calendar API

## ระบบทีม (กำลังสร้างบน branch `team-app`)

ทำแล้ว: ขั้นที่ 1–3 (ล็อกอิน ทีม โปรเจกต์ งาน บอร์ด ลิสต์ มอบหมาย/ตอบรับ กองกลาง งานของฉัน คอมเมนต์ ประวัติ)
to-do ส่วนตัวและปฏิทินเดิมยังเปิดได้จากหน้าตั้งค่า

### ตั้งค่า

1. ใส่ `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ใน `.env.local` (ดู `.env.example`)
2. รันไฟล์ใน `supabase/migrations/` ตามลำดับ (รันผ่าน SQL Editor ไฟล์ละครั้ง จึงไม่อยู่ในประวัติ migration)
3. Authentication → URL Configuration: ตั้ง Site URL และเพิ่ม `http://localhost:3000/**` ใน Redirect URLs
4. Google (ไม่บังคับ): เปิดใน Authentication → Providers แล้วเพิ่ม `https://<project-ref>.supabase.co/auth/v1/callback` ใน Google Console

ส่วนตั้งค่า Auth.js ในหัวข้อด้านบนของไฟล์นี้เลิกใช้แล้ว

### ทดสอบ

- สิทธิ์ในฐานข้อมูล: `npm run test:db` (ใช้ PGlite ไม่ต้องมี Docker)
- หน้าจอ: เข้าสู่ระบบ → สร้างทีม → สร้างลิงก์เชิญ → เปิดลิงก์ในอีกเบราว์เซอร์ด้วยบัญชีที่สอง → กดเข้าร่วม → สร้างโปรเจกต์

### สิ่งที่ยกจาก to-do เดิมมาใส่ในงานของทีม

quick add, งานย่อย, ความสำคัญ, ป้ายกำกับ, เวลาและการเตือน, งานทำซ้ำ, เดดไลน์, รูปแนบ

### ข้อสมมติ (สเปกไม่ได้ระบุ)

- มีผู้ดูแลได้หลายคน แต่ต้องเหลืออย่างน้อย 1 คน จึงต้องโอนสิทธิ์ก่อนออกจากทีมหรือลบบัญชี
- สมาชิกออกจากทีมเองได้ ส่วนการเชิญและเอาคนอื่นออกทำได้เฉพาะผู้ดูแล
- เชิญด้วยลิงก์ อายุ 7 วัน ใช้ได้ 20 ครั้ง สมาชิกคนไหนก็สร้าง/ลบได้ เอาใครออกจากทีมแล้วลิงก์เก่าทั้งหมดถูกยกเลิก
- มีผู้ตรวจแล้วจบงานได้ทางเดียวคือส่งตรวจ ใครก็เปลี่ยนผู้ตรวจได้ (ลงประวัติ)
- เช็กลิสต์ของงานทำซ้ำถูกรีเซ็ตเมื่อเลื่อนรอบ
- โปรเจกต์ลบไม่ได้ ใช้การเก็บเข้าคลัง (`archived`) แทน
- ลบทีมแล้วข้อมูลในทีมหายทั้งหมด
- `profiles` เก็บแค่ชื่อที่แสดง ไม่คัดลอกอีเมล
- ปฏิเสธงาน: เข้ากองกลาง (ตามคู่มือ 27 พ.ย.)
- ผู้มอบยอมรับวันใหม่ที่ผู้รับเสนอ = ผู้รับรับงานแล้ว ถ้าเสนอวันอื่น ผู้รับต้องตอบอีกครั้ง
- ออกจากทีมหรือลบบัญชี งานที่ยังไม่เสร็จกลับกองกลาง
- ทุกคนในทีมลบงานได้ กด "เลิกทำ" ในหน้างานเพื่อกู้คืน
- บอร์ดมีคอลัมน์ "รอตอบรับ" เพิ่มจาก Figma เพื่อให้ทุกคนเห็นครบ
- งานทำซ้ำ: ติ๊กเสร็จแล้วเลื่อนไปรอบถัดไป (คำนวณตามเวลาไทย)

### เอกสารที่ยึด

คู่มือ 27 พ.ย. 2026 มาก่อนสเปกเดิม (ไม่ทำ LINE, แจ้งเตือนใช้กระดิ่ง + Web Push + อีเมล)

### ยังไม่ได้ทำ

shadcn/ui, TanStack Query, React Hook Form + Zod, ผู้ช่วย, ไฟล์แนบ, งานร่วม 3 แบบ, Daily Update, @mention/สะกิด/ขอช่วย/ติดตาม, PWA ออฟไลน์, การแจ้งเตือน,
Realtime, ค้นหา, คีย์ลัด, deploy

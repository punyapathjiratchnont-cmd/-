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

## ระบบทีม (branch `team-app`)

ทำตามคู่มือ 27 พ.ย. 2026 (ยึดก่อนสเปกเดิม ไม่ทำ LINE)

มีแล้ว: ล็อกอิน (ลิงก์อีเมล / Google), ชื่อและสีอวาตาร์, ทีม + ลิงก์เชิญ, โปรเจกต์, งานของฉัน, บอร์ด, ลิสต์, กองกลาง,
รับงาน/ขอเลื่อน/ปฏิเสธ, ตรวจงานโดยเพื่อน, งานย่อย, งานร่วม 3 แบบ, ผู้ช่วย, อัปเดตประจำวัน, ภาพรวมทีม,
ไฟล์แนบ (Storage ไม่เกิน 10 MB), ติ๊กเสร็จจากแถวพร้อม "เลิกทำ", แสดงทีละ 50 รายการ,
คอมเมนต์ @พูดถึง, สะกิด, ขอความช่วยเหลือ, ติดตามงาน, กระดิ่งแจ้งเตือน, Web Push, อีเมลสำรอง, ติดตั้งเป็นแอป,
อ่านออฟไลน์, อัปเดตสด (Realtime), แผงรายละเอียดด้านขวา (คอม) / เลื่อนขึ้น (มือถือ), กล่องโต้ตอบขอเลื่อน/ปฏิเสธ/ตรวจงาน, ค้นหา + มุมมองที่บันทึก, คีย์ลัด (N, /, G แล้ว M, Esc)

### ตั้งค่า

1. `.env.local` ดูชื่อตัวแปรใน `.env.example` (กุญแจ Push สร้างไว้แล้วในเครื่องนี้)
2. รันไฟล์ใน `supabase/migrations/` ตามลำดับชื่อไฟล์ ใน SQL Editor ไฟล์ละครั้ง (โปรเจกต์ปัจจุบัน: เหลือแค่ `supabase/run-now.sql`)
3. Authentication → URL Configuration: Site URL + Redirect URLs `http://localhost:3000/**` (และโดเมนจริงเมื่อขึ้น Vercel)
4. Push และอีเมล: ใส่ `SUPABASE_SECRET_KEY` (Project Settings → API Keys → Secret) ฝั่งเซิร์ฟเวอร์เท่านั้น
   อีเมลสำรองใช้ Resend: `RESEND_API_KEY`, `EMAIL_FROM`
5. งานตามเวลา (เตือนใกล้ครบกำหนด / ยังไม่ตอบรับ 24 ชม. / อัปเดตประจำวัน) ใช้ pg_cron ทุก 10 นาที ตั้งให้อัตโนมัติใน migration
   หลังขึ้น Vercel ให้ตั้ง pg_cron เรียก `POST https://<โดเมน>/api/push/dispatch` ด้วย header `Authorization: Bearer <CRON_SECRET>`
   เพื่อส่ง Push ของงานตามเวลา (Push จากการกดในแอปส่งทันทีอยู่แล้ว)

### ทดสอบ

- สิทธิ์และกติกาในฐานข้อมูล: `npm run test:db` (PGlite ไม่ต้องมี Docker)
- หน้าจอ: ล็อกอิน 2 บัญชี (หน้าต่างปกติ + ไม่ระบุตัวตน) แล้วลองมอบงาน ตอบรับ สะกิด ขอช่วย และส่งอัปเดตประจำวัน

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

### โครงสร้างตามคู่มือ

- ข้อมูล: `src/lib/queries.ts` ดึงข้อมูลชุดเดียว เซิร์ฟเวอร์ดึงไว้ก่อน (`components/prefetch.tsx`) แล้ว TanStack Query ในเบราว์เซอร์อัปเดตต่อ (Realtime สั่งดึงใหม่)
- ฟอร์ม: `components/zform.tsx` (React Hook Form) ตรวจด้วย schema ใน `src/lib/schemas.ts` ชุดเดียวกับ Server Actions
- กดปุ่ม: `hooks/use-action.ts` เปลี่ยนในแคชทันที ไม่สำเร็จย้อนกลับ + "ลองใหม่"
- ข้อความบนหน้าจอ: `src/lib/th.ts` ไฟล์เดียว (หน้า to-do ส่วนตัว/ปฏิทินเดิมใช้ `src/lib/i18n.ts`)
- หน้าตา: shadcn/ui (`components/ui`) ผูกกับโทเคนสี Figma ใน `globals.css`

### ยังไม่ได้ทำ / ต่างจากคู่มือ

- ปิด/เปิดประเภทแจ้งเตือนมีผลกับ Push เท่านั้น กระดิ่งเก็บทุกเรื่อง
- มุมมองที่บันทึกเก็บในเครื่อง ไม่ข้ามอุปกรณ์
- ยังไม่ได้ทดสอบ Lighthouse (ต้องขึ้น HTTPS ก่อน)
- ปุ่ม Google ในหน้าเข้าสู่ระบบเป็นฟอร์มธรรมดา เพราะต้องพาไปหน้า Google

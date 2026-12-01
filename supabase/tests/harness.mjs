// Postgres ในหน่วยความจำ (PGlite) + จำลองเฉพาะส่วนของ Supabase ที่ migration ใช้
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    email_confirmed_at timestamptz,
    raw_user_meta_data jsonb not null default '{}'
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`;

export const uid = (n) => `00000000-0000-0000-0000-00000000000${n}`;

/** @param {[string, string][]} users [id, email] */
export async function createTestDb(users) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = new URL("../migrations/", import.meta.url);
  for (const file of (await readdir(dir)).sort()) {
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  }
  for (const [id, email] of users) {
    await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [id, email]);
  }

  /** รัน SQL ในฐานะผู้ใช้คนนั้น (RLS ทำงานจริง) — null = ไม่ล็อกอิน */
  async function as(userId, sql, params = []) {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
    await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
    try {
      return await db.query(sql, params);
    } finally {
      await db.exec("reset role");
    }
  }
  const rows = async (...args) => (await as(...args)).rows;
  const affected = async (...args) => (await as(...args)).affectedRows;
  return { db, as, rows, affected };
}

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { timingSafeEqual } from "crypto";
import { one } from "@/lib/db";
import { createSession, cookieOptions, SESSION_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";

function safeEqual(a: string, b: string) {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
}

export async function POST(req: Request) {
  const { username, password } = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
  if (!password) return NextResponse.json({ error: "Enter your password" }, { status: 400 });

  const name = (username ?? "").trim();
  // A blank username means the original (owner) account, so the old login keeps working.
  const user = name
    ? await one<{ id: string; password_hash: string | null; is_owner: boolean }>(
        `SELECT id, password_hash, is_owner FROM users WHERE lower(username) = lower($1)`,
        [name]
      )
    : await one<{ id: string; password_hash: string | null; is_owner: boolean }>(`SELECT id, password_hash, is_owner FROM users WHERE id = 'owner'`);

  let ok = false;
  if (user?.password_hash) {
    ok = await bcrypt.compare(password, user.password_hash);
  } else if (user?.is_owner) {
    // Owner without a stored password: use the password from the Vercel settings.
    const hash = process.env.APP_PASSWORD_HASH;
    const plain = process.env.APP_PASSWORD;
    if (hash) ok = await bcrypt.compare(password, hash);
    else if (plain) ok = safeEqual(password, plain);
  }

  if (!ok || !user) {
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ error: "Wrong username or password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSession(user.id), cookieOptions);
  return res;
}

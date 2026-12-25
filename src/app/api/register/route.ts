import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createSessionToken, hashPassword, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { createUser, findUserByEmail, publicUser } from "@/lib/users";
import { guardAuthEndpoint } from "@/lib/guard";

export async function POST(req: Request) {
  const limited = guardAuthEndpoint(req, "register");
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim();
  const name = String(body?.name ?? "").trim();
  const password = String(body?.password ?? "");

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
  }
  if (await findUserByEmail(email)) {
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
  }

  const user = await createUser({
    id: crypto.randomUUID(),
    email,
    name: name || email.split("@")[0],
    passwordHash: await hashPassword(password),
    role: "user",
    provider: "credentials",
  });
  const token = await createSessionToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    provider: "credentials",
  });
  const res = NextResponse.json({ user: publicUser(user) }, { status: 201 });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}

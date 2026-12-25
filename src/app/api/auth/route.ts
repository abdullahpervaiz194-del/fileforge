import { NextResponse } from "next/server";
import {
  getSession,
  createSessionToken,
  verifyPassword,
  sessionCookieOptions,
  SESSION_COOKIE,
  isGoogleOAuthConfigured,
} from "@/lib/auth";
import { findUserByEmail, ensureBootstrapAdmin, publicUser } from "@/lib/users";
import { guardAuthEndpoint } from "@/lib/guard";

export async function POST(req: Request) {
  const limited = guardAuthEndpoint(req, "login");
  if (limited) return limited;

  await ensureBootstrapAdmin();
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim();
  const password = String(body?.password ?? "");
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
  }

  const user = await findUserByEmail(email);
  if (!user) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
  if (!user.passwordHash && user.provider === "google") {
    return NextResponse.json(
      { error: "This account uses Google Sign-In. Please click 'Continue with Google'." },
      { status: 400 }
    );
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const session = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    provider: user.provider ?? "credentials",
    avatar: user.avatar,
  };
  const token = await createSessionToken(session);
  const res = NextResponse.json({ user: publicUser(user) });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
}

export async function GET() {
  const user = await getSession();
  return NextResponse.json({
    user,
    providers: {
      google: isGoogleOAuthConfigured(),
    },
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}

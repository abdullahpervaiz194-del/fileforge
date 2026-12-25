import { NextResponse } from "next/server";
import { getSession, type SessionUser } from "./auth";
import { rateLimit, clientIp } from "./rateLimit";
import { getTool } from "./tools";

export interface GuardContext {
  user: SessionUser | null;
  key: string;
}

const ANON_LIMIT = 25;      // conversions per 10 min for anonymous
const USER_LIMIT = 120;     // conversions per 10 min for logged-in users
const AUTH_LIMIT = 25;      // auth endpoints per 10 min
const WINDOW_MS = 10 * 60_000;

export async function guard(
  req: Request,
  slug: string,
  requireAuth?: boolean
): Promise<{ error?: NextResponse; ctx?: GuardContext; limit?: number }> {
  const tool = getTool(slug);
  if (!tool) return { error: NextResponse.json({ error: "Tool not found" }, { status: 404 }) };

  const user = await getSession();
  const needsAuth = requireAuth ?? tool.requiresAuth;
  if (needsAuth && !user) {
    return { error: NextResponse.json({ error: "Authentication required for this tool. Please sign in." }, { status: 401 }) };
  }

  const key = `tool:${user?.id ?? clientIp(req)}`;
  const limit = user ? USER_LIMIT : ANON_LIMIT;
  const rl = rateLimit(key, limit, WINDOW_MS);
  if (!rl.allowed) {
    return {
      error: NextResponse.json(
        {
          error: `Rate limit exceeded. ${user ? "" : "Sign in for 5× higher limits or "}retry after ${rl.retryAfterSec}s.`,
          retryAfterSec: rl.retryAfterSec,
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      ),
    };
  }
  return { ctx: { user, key }, limit };
}

export function guardAuthEndpoint(req: Request, kind: "login" | "register" | "google"): NextResponse | null {
  const rl = rateLimit(`auth:${kind}:${clientIp(req)}`, AUTH_LIMIT, WINDOW_MS);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Retry after ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  return null;
}

const MAX_SIZE = 100 * 1024 * 1024; // 100 MB per file

export function validateFiles(files: File[], toolSlug: string): NextResponse | null {
  if (!files.length) return NextResponse.json({ error: "No files uploaded" }, { status: 400 });
  for (const f of files) {
    if (f.size > MAX_SIZE) return NextResponse.json({ error: `File ${f.name} exceeds 100 MB limit` }, { status: 413 });
  }
  void toolSlug;
  return null;
}

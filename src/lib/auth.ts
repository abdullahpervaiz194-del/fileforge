import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

export type Role = "admin" | "user";
export type AuthProvider = "credentials" | "google";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  provider?: AuthProvider;
  avatar?: string;
}

function getSecretKey(): Uint8Array {
  const raw = process.env.AUTH_SECRET;
  if (!raw && process.env.NODE_ENV === "production") {
    console.warn("[auth] AUTH_SECRET is not set in production! Set AUTH_SECRET in your environment variables.");
  }
  return new TextEncoder().encode(
    raw || "dev-only-local-fallback-secret-set-AUTH_SECRET-in-env-0123456789"
  );
}

export const SESSION_COOKIE = "ft_session";
export const OAUTH_STATE_COOKIE = "ft_oauth_state";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export function isGoogleOAuthConfigured(): boolean {
  const id = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  return Boolean(
    id &&
      secret &&
      !id.startsWith("your-google-client-id") &&
      !secret.startsWith("your-google-client-secret")
  );
}

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 12);
}

export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(pw, hash);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.id !== "string" || typeof payload.email !== "string") return null;
    return {
      id: payload.id,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "",
      role: payload.role === "admin" ? "admin" : "user",
      provider: payload.provider === "google" ? "google" : "credentials",
      avatar: typeof payload.avatar === "string" ? payload.avatar : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  };
}

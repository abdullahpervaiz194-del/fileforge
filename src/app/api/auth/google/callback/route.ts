import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  createSessionToken,
  isGoogleOAuthConfigured,
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth";
import { upsertGoogleUser } from "@/lib/users";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

function getAppOrigin(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${host}`;
}

function redirectError(origin: string, code: string) {
  const res = NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(code)}`, origin));
  res.cookies.set(OAUTH_STATE_COOKIE, "", { maxAge: 0, path: "/" });
  return res;
}

export async function GET(req: Request) {
  const origin = getAppOrigin(req);
  if (!isGoogleOAuthConfigured()) {
    return redirectError(origin, "google_not_configured");
  }

  const url = new URL(req.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectError(origin, oauthError === "access_denied" ? "google_cancelled" : "google_failed");
  }

  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  if (!code || !returnedState) {
    return redirectError(origin, "google_invalid_response");
  }

  const store = await cookies();
  const rawCookie = store.get(OAUTH_STATE_COOKIE)?.value;
  if (!rawCookie) {
    return redirectError(origin, "google_state_expired");
  }

  let saved: { state: string; codeVerifier: string; nextPath: string; redirectUri: string };
  try {
    saved = JSON.parse(Buffer.from(rawCookie, "base64url").toString("utf8"));
  } catch {
    return redirectError(origin, "google_state_invalid");
  }

  const a = Buffer.from(saved.state ?? "");
  const b = Buffer.from(returnedState);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return redirectError(origin, "google_state_mismatch");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET!.trim();

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: saved.redirectUri,
        grant_type: "authorization_code",
        code_verifier: saved.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      return redirectError(origin, "google_token_exchange_failed");
    }

    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) {
      return redirectError(origin, "google_missing_id_token");
    }

    const { payload } = await jwtVerify(tokens.id_token, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });

    const email = typeof payload.email === "string" ? payload.email : "";
    const sub = typeof payload.sub === "string" ? payload.sub : "";
    const name = typeof payload.name === "string" ? payload.name : email.split("@")[0];
    const picture = typeof payload.picture === "string" ? payload.picture : undefined;

    if (!email || !sub || payload.email_verified === false) {
      return redirectError(origin, "google_unverified_email");
    }

    const user = await upsertGoogleUser({ email, name, googleSub: sub, avatar: picture });
    const sessionToken = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      provider: "google",
      avatar: user.avatar,
    });

    const safeNext =
      saved.nextPath && saved.nextPath.startsWith("/") && !saved.nextPath.startsWith("//")
        ? saved.nextPath
        : "/";

    const res = NextResponse.redirect(new URL(safeNext, origin));
    res.cookies.set(SESSION_COOKIE, sessionToken, sessionCookieOptions());
    res.cookies.set(OAUTH_STATE_COOKIE, "", { maxAge: 0, path: "/" });
    return res;
  } catch {
    return redirectError(origin, "google_verification_failed");
  }
}

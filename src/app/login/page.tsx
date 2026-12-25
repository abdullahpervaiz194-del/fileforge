"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";
import { GoogleLogo } from "@/components/AuthModal";
import { useAuth } from "@/components/AuthContext";

const OAUTH_ERRORS: Record<string, string> = {
  google_not_configured:
    "Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local (or your deployment environment variables).",
  google_cancelled: "Google sign-in was cancelled.",
  google_state_expired: "Sign-in session expired. Please try again.",
  google_state_mismatch: "Security verification failed. Please try again.",
  google_token_exchange_failed: "Could not exchange Google authorization code. Check your Client Secret and Redirect URI.",
  google_unverified_email: "Your Google account email is not verified.",
  google_verification_failed: "Google token verification failed. Please try again.",
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { googleConfigured, refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const code = searchParams.get("error");
    if (code) {
      setError(OAUTH_ERRORS[code] ?? "Google sign-in failed. Please try again.");
    }
  }, [searchParams]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        return;
      }
      await refreshUser();
      const next = searchParams.get("next");
      router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function signInGoogle() {
    if (!googleConfigured) {
      setError(OAUTH_ERRORS.google_not_configured);
      return;
    }
    const next = searchParams.get("next") || "/";
    window.location.href = `/api/auth/google?next=${encodeURIComponent(next)}`;
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-[#27272a] dark:bg-[#121216]">
        <div className="border-b border-slate-200 p-6 dark:border-[#27272a]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 font-mono text-sm font-bold text-white shadow-lg shadow-indigo-600/30">
              FF
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Sign In to FileForge
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Welcome back! Enter your credentials or use Google.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <button
            type="button"
            onClick={signInGoogle}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-100 dark:hover:border-[#3f3f46] dark:hover:bg-[#18181b]"
          >
            <GoogleLogo className="h-4 w-4" />
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200 dark:border-[#27272a]" />
            <span className="mx-3 font-mono text-[10px] uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              OR SIGN IN WITH EMAIL
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-[#27272a]" />
          </div>

          <form onSubmit={submit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="email"
                  required
                  placeholder="alex@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#09090b] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#09090b] dark:text-white"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <span>{busy ? "Signing in…" : "Sign In"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-zinc-400">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Sign Up Free
            </Link>
          </p>
        </div>

        <div className="flex items-center justify-center gap-1.5 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Secured via HTTP-Only Signed JWT &amp; Google OAuth 2.0</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-md animate-pulse rounded-2xl bg-slate-200 dark:bg-[#18181b]" />}>
      <LoginForm />
    </Suspense>
  );
}

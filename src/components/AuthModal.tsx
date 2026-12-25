"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Lock, Mail, ShieldCheck, User, UserPlus, X } from "lucide-react";

export function GoogleLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

interface AuthModalProps {
  initialTab?: "signin" | "signup";
  googleConfigured: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export function AuthModal({
  initialTab = "signin",
  googleConfigured,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const pathname = usePathname() || "/";
  const [tab, setTab] = useState<"signin" | "signup">(initialTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [googleHint, setGoogleHint] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setGoogleHint(false);
    try {
      const endpoint = tab === "signin" ? "/api/auth" : "/api/register";
      const payload = tab === "signin" ? { email, password } : { name, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Authentication failed");
        return;
      }
      await onSuccess();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function handleGoogleClick() {
    if (!googleConfigured) {
      setGoogleHint(true);
      setError("");
      return;
    }
    window.location.href = `/api/auth/google?next=${encodeURIComponent(pathname)}`;
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tab === "signin" ? "Sign in to FileForge" : "Create FileForge account"}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#27272a] dark:bg-[#121216]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5 dark:border-[#27272a]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 font-mono text-sm font-bold text-white shadow-lg shadow-indigo-600/30">
              FF
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                {tab === "signin" ? "Sign In to FileForge" : "Create Your FileForge Account"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {tab === "signin"
                  ? "Welcome back! Sign in for 5× higher limits & synced history."
                  : "Unlock higher conversion quotas and sync your recent activity."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-[#27272a] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Segmented Tab Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#27272a] dark:bg-[#09090b]">
            <button
              type="button"
              onClick={() => {
                setTab("signup");
                setError("");
                setGoogleHint(false);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                tab === "signup"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              1. Sign Up Free
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setError("");
                setGoogleHint(false);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                tab === "signin"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
                  : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              2. Sign In
            </button>
          </div>

          {/* Continue with Google CTA */}
          <button
            type="button"
            onClick={handleGoogleClick}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-100 dark:hover:border-[#3f3f46] dark:hover:bg-[#18181b]"
          >
            <GoogleLogo className="h-4 w-4" />
            <span>{tab === "signin" ? "Continue with Google" : "Sign Up with Google"}</span>
          </button>

          {googleHint && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <p className="font-semibold">Google OAuth keys not set yet</p>
              <p className="mt-1 leading-relaxed opacity-90">
                Add <code className="rounded bg-black/10 px-1 font-mono dark:bg-black/40">GOOGLE_CLIENT_ID</code> and{" "}
                <code className="rounded bg-black/10 px-1 font-mono dark:bg-black/40">GOOGLE_CLIENT_SECRET</code> to your{" "}
                <code className="font-mono">.env.local</code> (or deployment env vars) with callback URI{" "}
                <code className="font-mono">/api/auth/google/callback</code>.
              </p>
            </div>
          )}

          {/* Divider */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200 dark:border-[#27272a]" />
            <span className="mx-3 font-mono text-[10px] uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              {tab === "signin" ? "OR SIGN IN WITH EMAIL" : "OR REGISTER WITH EMAIL"}
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-[#27272a]" />
          </div>

          {/* Credentials Form */}
          <form onSubmit={submit} className="space-y-3">
            {tab === "signup" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-zinc-400">
                  Full Name (Optional)
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    placeholder="Alex Morgan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#09090b] dark:text-white dark:placeholder:text-zinc-600"
                  />
                </div>
              </div>
            )}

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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#09090b] dark:text-white dark:placeholder:text-zinc-600"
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
                  minLength={tab === "signup" ? 8 : 1}
                  placeholder={tab === "signup" ? "Min 8 characters" : "••••••••"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#09090b] dark:text-white dark:placeholder:text-zinc-600"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <span>
                {busy
                  ? tab === "signin"
                    ? "Signing in…"
                    : "Creating account…"
                  : tab === "signin"
                    ? "Sign In"
                    : "Create Account & Sign Up"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="text-center text-xs text-slate-500 dark:text-zinc-400">
            {tab === "signin" ? (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("signup");
                    setError("");
                  }}
                  className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Sign Up Free First
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("signin");
                    setError("");
                  }}
                  className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Sign In
                </button>
              </>
            )}
          </p>
        </div>

        {/* Security Footer */}
        <div className="flex items-center justify-center gap-1.5 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span>Secured via HTTP-Only Signed JWT &amp; Google OAuth 2.0</span>
        </div>
      </div>
    </div>
  );
}

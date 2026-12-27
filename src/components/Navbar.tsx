"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Database,
  FileText,
  Home,
  Image as ImageIcon,
  Lock,
  LogOut,
  Menu,
  Search,
  Shield,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import { TOOLS } from "@/lib/tools";
import { ThemeToggle } from "./ThemeToggle";
import { useAuth } from "./AuthContext";

const CATEGORY_ICON = {
  image: ImageIcon,
  pdf: FileText,
  video: Video,
  data: Database,
};

const CATEGORY_COLOR = {
  image: "text-indigo-500 dark:text-indigo-400",
  pdf: "text-emerald-600 dark:text-emerald-400",
  video: "text-amber-600 dark:text-amber-400",
  data: "text-sky-600 dark:text-sky-400",
};

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, openAuthModal, logout } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOOLS;
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.formatBadge.toLowerCase().includes(q) ||
        t.extensions.some((ext) => ext.toLowerCase().includes(q))
    );
  }, [query]);

  const navItems = [
    { href: "/", label: "Bento Hub", icon: Home, color: "text-indigo-500 dark:text-indigo-400", active: pathname === "/" },
    { href: "/?cat=image#tools", label: "Images", icon: ImageIcon, color: "text-indigo-500 dark:text-indigo-400", active: false },
    { href: "/?cat=pdf#tools", label: "PDF & Docs", icon: FileText, color: "text-emerald-600 dark:text-emerald-400", active: false },
    { href: "/?cat=video#tools", label: "Media", icon: Video, color: "text-amber-600 dark:text-amber-400", active: false },
    { href: "/?cat=data#tools", label: "Data & ZIP", icon: Database, color: "text-sky-600 dark:text-sky-400", active: false },
    { href: "/#privacy", label: "Privacy", icon: Lock, color: "text-emerald-600 dark:text-emerald-400", active: false },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-[#27272a] dark:bg-[#09090b]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Brand Block */}
          <Link href="/" className="flex shrink-0 items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-extrabold text-white shadow-lg shadow-indigo-600/30 transition group-hover:scale-105">
              FF
            </div>
            <div className="leading-tight">
              <div className="flex items-baseline gap-1.5">
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  FileForge
                </span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                  v2.5
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                <span>HYBRID LOCAL ENGINE</span>
              </div>
            </div>
          </Link>

          {/* Center Navigation */}
          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    item.active
                      ? "border-slate-200 bg-slate-100 text-slate-900 dark:border-[#3f3f46] dark:bg-[#27272a] dark:text-white"
                      : "border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-[#18181b] dark:hover:text-white"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:text-slate-900 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-400 dark:hover:border-[#3f3f46] dark:hover:text-white"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search Tools</span>
              <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline dark:border-[#3f3f46] dark:bg-[#09090b] dark:text-zinc-400">
                ⌘K
              </kbd>
            </button>

            <ThemeToggle />

            {user ? (
              <div className="flex items-center gap-2">
                {user.role === "admin" && (
                  <Link
                    href="/admin"
                    className="hidden items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-500/20 sm:inline-flex dark:text-indigo-400"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Admin
                  </Link>
                )}
                <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 sm:flex dark:border-[#27272a] dark:bg-[#18181b]">
                  {user.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatar}
                      alt={user.name || user.email}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 font-mono text-[10px] font-bold uppercase text-white">
                      {(user.name || user.email).slice(0, 1)}
                    </span>
                  )}
                  <span className="max-w-[120px] truncate text-xs font-medium text-slate-700 dark:text-zinc-200">
                    {user.name || user.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:border-red-300 hover:text-red-600 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-400 dark:hover:border-red-500/40 dark:hover:text-red-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => openAuthModal("signin")}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-300 dark:hover:border-[#3f3f46] dark:hover:text-white"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal("signup")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Sign Up Free</span>
                </button>
              </div>
            )}

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 lg:hidden dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-300"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden dark:border-[#27272a] dark:bg-[#09090b]">
            <div className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-300"
                  >
                    <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
            {!user && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal("signin");
                  }}
                  className="rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 dark:border-[#27272a] dark:text-zinc-300"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal("signup");
                  }}
                  className="rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white"
                >
                  Sign Up Free
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Command Search Modal (⌘K) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-start justify-center bg-black/70 px-4 pt-16 backdrop-blur-sm sm:pt-24"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Search tools"
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#27272a] dark:bg-[#121216]">
            <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-[#27272a]">
              <Search className="h-4 w-4 shrink-0 text-indigo-500" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${TOOLS.length} tools (e.g. Video to GIF, HEIC, Excel to Word, PDF to Word, PSD, MP3)...`}
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-zinc-500"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-[#27272a] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              {filteredTools.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-zinc-500">
                  No converters match &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredTools.map((tool) => {
                    const Icon = CATEGORY_ICON[tool.category];
                    return (
                      <button
                        key={tool.slug}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          setQuery("");
                          router.push(`/tool/${tool.slug}`);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100 dark:hover:bg-[#18181b]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 dark:border-[#27272a] dark:bg-[#09090b]">
                            <Icon className={`h-4 w-4 ${CATEGORY_COLOR[tool.category]}`} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {tool.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
                              {tool.description}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
                          {tool.formatBadge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 font-mono text-[10px] text-slate-500 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-500">
              <span>{filteredTools.length} OF {TOOLS.length} MODULES</span>
              <span>ESC TO CLOSE</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

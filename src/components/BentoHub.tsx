"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  Image as ImageIcon,
  Layers,
  Search,
  ShieldAlert,
  ShieldCheck,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { CATEGORY_META, TOOLS, type ToolCategory } from "@/lib/tools";

const CATEGORIES: ToolCategory[] = ["image", "pdf", "video", "data"];

const CATEGORY_STYLES: Record<
  ToolCategory,
  {
    icon: typeof ImageIcon;
    iconBox: string;
    hoverBorder: string;
    exploreText: string;
    activeTab: string;
    badge: string;
  }
> = {
  image: {
    icon: ImageIcon,
    iconBox: "border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    hoverBorder: "hover:border-indigo-400 dark:hover:border-indigo-500/40",
    exploreText: "text-indigo-600 dark:text-indigo-400",
    activeTab: "border-indigo-500/40 bg-indigo-600 text-white",
    badge: "bg-indigo-500/10 text-indigo-600 border-indigo-500/20 dark:text-indigo-400",
  },
  pdf: {
    icon: FileText,
    iconBox: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    hoverBorder: "hover:border-emerald-400 dark:hover:border-emerald-500/40",
    exploreText: "text-emerald-600 dark:text-emerald-400",
    activeTab: "border-emerald-500/40 bg-emerald-600 text-white",
    badge: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400",
  },
  video: {
    icon: Video,
    iconBox: "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    hoverBorder: "hover:border-amber-400 dark:hover:border-amber-500/40",
    exploreText: "text-amber-600 dark:text-amber-400",
    activeTab: "border-amber-500/40 bg-amber-600 text-white",
    badge: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400",
  },
  data: {
    icon: Database,
    iconBox: "border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400",
    hoverBorder: "hover:border-sky-400 dark:hover:border-sky-500/40",
    exploreText: "text-sky-600 dark:text-sky-400",
    activeTab: "border-sky-500/40 bg-sky-600 text-white",
    badge: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-400",
  },
};

export function BentoHub() {
  const searchParams = useSearchParams();
  const [selectedCat, setSelectedCat] = useState<ToolCategory | "all">("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const catParam = searchParams.get("cat");
    if (catParam === "image" || catParam === "pdf" || catParam === "video" || catParam === "data") {
      setSelectedCat(catParam);
    } else if (catParam === "all") {
      setSelectedCat("all");
    }
  }, [searchParams]);

  const counts = useMemo(() => {
    return {
      image: TOOLS.filter((t) => t.category === "image").length,
      pdf: TOOLS.filter((t) => t.category === "pdf").length,
      video: TOOLS.filter((t) => t.category === "video").length,
      data: TOOLS.filter((t) => t.category === "data").length,
    };
  }, []);

  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (selectedCat !== "all" && tool.category !== selectedCat) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.formatBadge.toLowerCase().includes(q) ||
        tool.extensions.some((ext) => ext.toLowerCase().includes(q))
      );
    });
  }, [selectedCat, query]);

  // Featured wide Bento cards show first when browsing "all" without active search query
  const showFeaturedBannerCards = selectedCat === "all" && !query.trim();
  const featuredSlugs = new Set(["mp4-to-gif", "pdf-to-docx"]);
  const orderedTools = useMemo(() => {
    if (!showFeaturedBannerCards) return visibleTools;
    const featured = visibleTools.filter((t) => featuredSlugs.has(t.slug));
    const rest = visibleTools.filter((t) => !featuredSlugs.has(t.slug));
    return [...featured, ...rest];
  }, [visibleTools, showFeaturedBannerCards]);

  function selectCategory(cat: ToolCategory) {
    setSelectedCat((prev) => (prev === cat ? "all" : cat));
    const el = document.getElementById("tools");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-8">
      {/* Compact Horizontal Bento Hero Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-[#27272a] dark:bg-[#18181b]">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                BENTO CONVERTER SUITE
              </span>
              <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-zinc-500">
                {TOOLS.length} HYBRID CONVERSION TOOLS
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              FileForge — Free Private Online File Converter
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-zinc-400">
              Convert images, PDFs, Word &amp; Excel documents, audio, video, and data tables in seconds.
              Browser-local Canvas/PDF.js modules plus zero-retention native engines.
            </p>
          </div>

          <div className="relative w-full md:w-80 lg:w-96">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search formats (HEIC, PDF, MP4, PSD, JSON)..."
              aria-label="Filter conversion tools"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#09090b] dark:text-white dark:placeholder:text-zinc-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column Category Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CATEGORIES.map((cat) => {
          const meta = CATEGORY_META[cat];
          const style = CATEGORY_STYLES[cat];
          const Icon = style.icon;
          const isSelected = selectedCat === cat;

          return (
            <button
              key={cat}
              type="button"
              onClick={() => selectCategory(cat)}
              className={`group flex flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                isSelected
                  ? "border-indigo-500 bg-white shadow-md ring-1 ring-indigo-500/30 dark:border-indigo-500/60 dark:bg-[#18181b]"
                  : `border-slate-200 bg-white shadow-sm dark:border-[#27272a] dark:bg-[#18181b] ${style.hoverBorder}`
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border transition group-hover:scale-105 ${style.iconBox}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
                    {counts[cat]} Tools Active
                  </span>
                </div>

                <h2 className="mt-4 text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  {meta.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                  {meta.blurb}
                </p>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {meta.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-[#27272a]/80">
                <span className="text-slate-500 dark:text-zinc-500">
                  {isSelected ? "Filtered · Click to reset" : `Filter ${meta.shortTitle.toLowerCase()}`}
                </span>
                <span className={`font-semibold ${style.exploreText}`}>
                  Explore →
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Filter Tabs + Live Status */}
      <section id="tools" className="scroll-mt-20 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCat("all")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                selectedCat === "all"
                  ? "border-slate-800 bg-slate-900 text-white dark:border-[#3f3f46] dark:bg-[#27272a] dark:text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-400 dark:hover:text-white"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              All {TOOLS.length} Modules
            </button>

            {CATEGORIES.map((cat) => {
              const meta = CATEGORY_META[cat];
              const style = CATEGORY_STYLES[cat];
              const Icon = style.icon;
              const active = selectedCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? style.activeTab
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-400 dark:hover:text-white"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-white" : style.exploreText}`} />
                  {meta.shortTitle} ({counts[cat]})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            <span>{visibleTools.length} MODULES READY</span>
          </div>
        </div>

        {/* Bento Grid */}
        {orderedTools.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-[#27272a] dark:bg-[#18181b]">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No tools matched &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Try searching a format like HEIC, PDF, DOCX, MP4, GIF, PSD, CSV, JSON, or ZIP.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCat("all");
              }}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {orderedTools.map((tool) => {
              const style = CATEGORY_STYLES[tool.category];
              const Icon = style.icon;
              const isFeaturedWide = showFeaturedBannerCards && featuredSlugs.has(tool.slug);

              if (isFeaturedWide) {
                return (
                  <Link
                    key={tool.slug}
                    href={`/tool/${tool.slug}`}
                    className={`group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md md:col-span-2 dark:border-[#27272a] dark:bg-[#18181b] ${style.hoverBorder}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${style.badge}`}
                        >
                          {tool.slug === "mp4-to-gif" ? "PRIORITY PROCESS" : "ESSENTIAL DOCUMENT ENGINE"}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                          <Activity className={`h-3 w-3 ${style.exploreText}`} />
                          HIGH-SPEED ENGINE
                        </span>
                      </div>

                      <h3 className="mt-3 text-xl font-bold tracking-tight text-slate-900 transition group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                        {tool.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                        {tool.description}
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#27272a] dark:bg-[#09090b]">
                          <p className="font-mono text-[9px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                            INPUT FORMAT
                          </p>
                          <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                            {tool.extensions.join(" / ")}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#27272a] dark:bg-[#09090b]">
                          <p className="font-mono text-[9px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                            OUTPUT PIPELINE
                          </p>
                          <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            {tool.formatBadge}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-[#27272a]/80">
                      <div className="flex items-center gap-2">
                        <div className={`flex h-7 w-7 items-center justify-center rounded-lg border ${style.iconBox}`}>
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                          {tool.engineLabel}
                        </span>
                      </div>
                      <span className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition group-hover:translate-x-0.5 group-hover:border-indigo-500/40 group-hover:text-indigo-600 dark:border-[#27272a] dark:text-zinc-400 dark:group-hover:text-white">
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              }

              return (
                <Link
                  key={tool.slug}
                  href={`/tool/${tool.slug}`}
                  className={`group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-[#27272a] dark:bg-[#18181b] ${style.hoverBorder}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${style.iconBox}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        {tool.badge && (
                          <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-300">
                            {tool.badge}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
                        {tool.formatBadge}
                      </span>
                    </div>

                    <h3 className="mt-3.5 text-sm font-bold tracking-tight text-slate-900 transition group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                      {tool.name}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                      {tool.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-[#27272a]/80">
                    <span className="truncate font-mono text-[10px] text-slate-500 dark:text-zinc-500">
                      {tool.engineLabel}
                    </span>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-400 transition group-hover:translate-x-0.5 group-hover:border-indigo-500/40 group-hover:text-indigo-600 dark:border-[#27272a] dark:text-zinc-500 dark:group-hover:text-white">
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Telemetry Status Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "EXECUTION MODE", value: "HYBRID LOCAL + NATIVE", tone: "text-slate-900 dark:text-white" },
          { label: "ACTIVE MODULES", value: `${TOOLS.length} CONVERTERS`, tone: "text-indigo-600 dark:text-indigo-400" },
          { label: "FILE RETENTION", value: "0 BYTES STORED", tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "SYSTEM STATE", value: "● NOMINAL", tone: "text-emerald-600 dark:text-emerald-400" },
        ].map((item) => (
          <div
            key={item.label}
            className="flex flex-col justify-between gap-1 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center dark:border-[#27272a] dark:bg-[#18181b]"
          >
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
              {item.label}:
            </span>
            <span className={`font-mono text-[11px] font-bold tracking-wide ${item.tone}`}>
              {item.value}
            </span>
          </div>
        ))}
      </section>

      {/* Privacy Specification Comparison Card */}
      <section
        id="privacy"
        className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#27272a] dark:bg-[#18181b]"
      >
        <span className="inline-block rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
          PRIVACY SPECIFICATION
        </span>
        <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Why Zero-Retention &amp; Local Conversion Is Superior
        </h2>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm dark:text-zinc-400">
          Traditional file converters persist uploads in third-party buckets and gate basic exports behind paywalls.
          FileForge executes locally wherever possible and purges all server buffers immediately after response.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-5 dark:border-red-500/20 dark:bg-[#0d090a]">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
              <ShieldAlert className="h-4 w-4" />
              TRADITIONAL ONLINE CLOUD CONVERTERS
            </div>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-700 dark:text-zinc-400">
              <li className="flex items-start gap-2">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                <span>Stores contracts, IDs, and private photos on third-party servers for hours.</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                <span>Enforces strict 2-file daily quotas, ad clutter, and forced watermark paywalls.</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                <span>Slow multi-step queue wait times before downloads even begin.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 dark:border-emerald-500/20 dark:bg-[#090f0c]">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              FILEFORGE HYBRID BENTO SUITE
            </div>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-700 dark:text-zinc-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>
                  <strong className="text-slate-900 dark:text-white">Zero Retention:</strong> Client-side PDF/Canvas tools never leave your device; server buffers are wiped immediately.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>
                  <strong className="text-slate-900 dark:text-white">All {TOOLS.length} Tools Ready:</strong> Instant previews, before/after size deltas, and direct ZIP/file downloads.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>
                  <strong className="text-slate-900 dark:text-white">Google &amp; Email Auth:</strong> Optional one-click Google sign-in unlocks 5× higher rate limits.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

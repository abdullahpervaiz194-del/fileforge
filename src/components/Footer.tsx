import Link from "next/link";
import { Cpu, ShieldCheck, Sparkles, CheckCircle2 } from "lucide-react";
import { TOOLS } from "@/lib/tools";

const FOOTER_GROUPS = [
  {
    title: "IMAGE CONVERTERS",
    count: TOOLS.filter((t) => t.category === "image").length,
    links: [
      { slug: "heic-to-jpg", label: "HEIC to JPG" },
      { slug: "webp-to-png", label: "WebP to PNG" },
      { slug: "png-to-svg", label: "PNG to SVG Vectorizer" },
      { slug: "psd-to-png", label: "PSD to PNG" },
      { slug: "image-compressor", label: "Image Compressor" },
      { slug: "watermark-id-photos", label: "Watermark ID & Photos" },
    ],
  },
  {
    title: "PDF & DOCUMENTS",
    count: TOOLS.filter((t) => t.category === "pdf").length,
    links: [
      { slug: "pdf-to-docx", label: "PDF to Word (.DOCX)" },
      { slug: "docx-to-pdf", label: "Word (.DOCX) to PDF" },
      { slug: "xlsx-to-docx", label: "Excel (.XLSX) to Word" },
      { slug: "xlsx-to-pdf", label: "Excel (.XLSX) to PDF" },
      { slug: "merge-pdf", label: "Merge PDF" },
      { slug: "sign-pdf", label: "Sign PDF Online" },
    ],
  },
  {
    title: "AUDIO & VIDEO",
    count: TOOLS.filter((t) => t.category === "video").length,
    links: [
      { slug: "mp4-to-gif", label: "Video to GIF" },
      { slug: "mp4-to-mp3", label: "Video to MP3" },
      { slug: "mov-to-mp4", label: "MOV to MP4" },
      { slug: "gif-to-mp4", label: "GIF to MP4" },
      { slug: "video-compressor", label: "Video Compressor" },
      { slug: "wav-to-mp3", label: "WAV to MP3" },
    ],
  },
  {
    title: "DATA & ARCHIVES",
    count: TOOLS.filter((t) => t.category === "data").length,
    links: [
      { slug: "xlsx-to-csv", label: "Excel to CSV" },
      { slug: "json-to-csv", label: "JSON to CSV" },
      { slug: "csv-to-xlsx", label: "CSV to Excel" },
      { slug: "json-formatter", label: "JSON Formatter" },
      { slug: "markdown-to-html", label: "Markdown to HTML" },
      { slug: "unzip-files", label: "Unzip Files Online" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white dark:border-[#27272a] dark:bg-[#09090b]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Top 3 Feature Callouts */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#27272a] dark:bg-[#121216]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                ZERO-RETENTION PRIVACY
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                Browser-local tools never upload a single byte. Server conversions execute in memory and discard immediately.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#27272a] dark:bg-[#121216]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                NATIVE &amp; CANVAS ACCELERATED
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                Powered by PDF.js, Canvas2D, libvips Sharp, PDF-Lib, and FFmpeg for studio-grade speed and output fidelity.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#27272a] dark:bg-[#121216]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {TOOLS.length} TOOLS · NO PAYWALLS
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                No forced watermarks or subscription traps. Sign in with Google or Email anytime for 5× higher quotas.
              </p>
            </div>
          </div>
        </div>

        {/* Sitemap */}
        <div className="mt-10 grid grid-cols-2 gap-8 border-t border-slate-200 pt-10 md:grid-cols-5 dark:border-[#27272a]">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 font-mono text-xs font-bold text-white">
                FF
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                FileForge Hub
              </span>
            </Link>
            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
              Unified privacy-first file conversion suite for images, PDFs, Office docs, media, and structured data.
            </p>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              <span>Zero Document Retention</span>
            </div>
          </div>

          {FOOTER_GROUPS.map((g) => (
            <div key={g.title}>
              <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
                {g.title}{" "}
                <span className="text-slate-400 dark:text-zinc-500">({g.count})</span>
              </h4>
              <ul className="mt-3 space-y-2">
                {g.links.map((item) => (
                  <li key={item.slug}>
                    <Link
                      href={`/tool/${item.slug}`}
                      className="text-xs text-slate-600 transition hover:text-indigo-600 dark:text-zinc-400 dark:hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Copyright */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row dark:border-[#27272a] dark:text-zinc-500">
          <p>© {new Date().getFullYear()} FileForge. Built for fast, private file conversion.</p>
          <div className="flex items-center gap-5">
            <Link href="/#privacy" className="hover:text-slate-900 dark:hover:text-white">
              Privacy Architecture
            </Link>
            <Link href="/#tools" className="hover:text-slate-900 dark:hover:text-white">
              All {TOOLS.length} Modules
            </Link>
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-white">
              Account
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle, ShieldCheck } from "lucide-react";
import { CATEGORY_META, getTool, TOOLS } from "@/lib/tools";
import { ToolRunner } from "@/components/ToolRunner";

export function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return { title: "Tool Not Found — FileForge" };
  return {
    title: `${tool.name} — FileForge`,
    description: tool.description,
  };
}

const MODULE_BADGE_STYLES = {
  image: "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  pdf: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  video: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  data: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
};

export default async function ToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();

  const catMeta = CATEGORY_META[tool.category];
  const related = TOOLS.filter(
    (t) => t.category === tool.category && t.slug !== slug
  ).slice(0, 6);

  const steps = [
    `Drop or select your ${tool.extensions.join(" / ")} ${tool.multi ? "files" : "file"} (or click Try Sample File).`,
    "Adjust optional stream parameters like quality, resolution, layout, or page order.",
    `Click Run ${tool.name} to execute via the ${tool.engineLabel}.`,
    "Inspect the live output preview and download your converted file or ZIP archive.",
  ];

  const faqs = [
    {
      q: `Is ${tool.name} private and safe?`,
      a:
        tool.mode === "client"
          ? "Yes — this module runs 100% locally in your browser using Canvas / PDF.js. Your file never leaves your device."
          : "Yes — conversions execute in ephemeral memory and temporary files are removed immediately after streaming the response.",
    },
    {
      q: "What file size limits apply?",
      a: "You can process files up to 100 MB per file. Anonymous visitors receive generous rate limits, and signing in with Google or Email unlocks 5× higher quotas.",
    },
    {
      q: "Does it add watermarks or reduce quality?",
      a: "Never! FileForge never stamps forced branding onto your exports, and lets you tune quality, DPI, bitrate, or lossless settings directly.",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Breadcrumb */}
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-indigo-600 dark:text-zinc-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to FileForge Hub
      </Link>

      {/* Module Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-[#27272a] dark:bg-[#18181b]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${MODULE_BADGE_STYLES[tool.category]}`}
              >
                {catMeta.shortTitle} MODULE
              </span>
              {tool.badge && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
                  {tool.badge}
                </span>
              )}
              <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                {tool.engineLabel}
              </span>
            </div>

            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {tool.name}
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-zinc-400">
              {tool.description}
            </p>
          </div>

          <div className="shrink-0 self-start rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-xs font-semibold text-indigo-600 sm:self-center dark:border-[#27272a] dark:bg-[#09090b] dark:text-indigo-400">
            {tool.formatBadge}
          </div>
        </div>
      </section>

      {/* Interactive Workspace */}
      <ToolRunner tool={tool} />

      {/* Execution Pipeline & Sandbox Info Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#27272a] dark:bg-[#18181b]">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
            <HelpCircle className="h-4 w-4 text-indigo-500" />
            EXECUTION PIPELINE
          </div>
          <ol className="mt-3.5 space-y-2.5">
            {steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-zinc-400">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 font-mono text-[10px] font-bold text-slate-700 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-300">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#27272a] dark:bg-[#18181b]">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              {tool.mode === "client" ? "ISOLATED BROWSER MEMORY" : "ZERO-RETENTION ARCHITECTURE"}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              {tool.mode === "client"
                ? "When processing files with this module, every pixel and page renders locally in your browser heap. Zero HTTP file uploads occur."
                : "Your uploaded payload is transformed in an isolated request stream and discarded immediately. No database or cloud bucket stores your files."}
            </p>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-[11px] dark:border-[#27272a] dark:bg-[#09090b]">
            <span className="text-slate-500 dark:text-zinc-500">Max stream size:</span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              100 MB / file
            </span>
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="space-y-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          FREQUENTLY ASKED QUESTIONS
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {faqs.map((faq) => (
            <div
              key={faq.q}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#27272a] dark:bg-[#18181b]"
            >
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">{faq.q}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Related Tools */}
      <section className="space-y-3">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          RELATED FILEFORGE TOOLS
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
          {related.map((item) => (
            <Link
              key={item.slug}
              href={`/tool/${item.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-indigo-400 dark:border-[#27272a] dark:bg-[#18181b] dark:hover:border-indigo-500/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400">
                    {item.formatBadge}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                </div>
                <h3 className="mt-2.5 text-xs font-bold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                  {item.name}
                </h3>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-zinc-400">
                  {item.description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

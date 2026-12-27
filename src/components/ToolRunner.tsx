"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  CopyPlus,
  Download,
  Eye,
  File as FileIcon,
  FileCheck2,
  Loader2,
  Lock,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { useAuth } from "./AuthContext";
import { SignaturePad } from "./SignaturePad";
import {
  buildClientZip,
  drawWatermarkToCanvas,
  inspectPdfPageCountClient,
  renderPdfPagesClient,
  watermarkImageClient,
  type ClientFileOutput,
} from "@/lib/clientTools";
import { generateSampleFilesForTool, hasSampleForTool } from "@/lib/sampleFiles";

interface OptionSpec {
  key: string;
  label: string;
  type: "range" | "number" | "text" | "select" | "color";
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  default: string;
}

const OPTIONS: Record<string, OptionSpec[]> = {
  "heic-to-jpg": [{ key: "quality", label: "JPEG Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "92" }],
  "webp-to-jpg": [{ key: "quality", label: "JPEG Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "90" }],
  "png-to-jpg": [{ key: "quality", label: "JPEG Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "90" }],
  "jfif-to-jpg": [{ key: "quality", label: "JPEG Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "92" }],
  "avif-to-jpg": [{ key: "quality", label: "JPEG Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "90" }],
  "psd-to-jpg": [{ key: "quality", label: "JPEG Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "92" }],
  "jpg-to-webp": [{ key: "quality", label: "WebP Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "85" }],
  "png-to-webp": [{ key: "quality", label: "WebP Quality", type: "range", min: 20, max: 100, step: 1, unit: "%", default: "85" }],
  "png-to-svg": [
    { key: "detail", label: "Trace Detail (px grid)", type: "range", min: 32, max: 140, step: 8, unit: "px", default: "72" },
    { key: "colorStep", label: "Color Simplification", type: "range", min: 8, max: 48, step: 4, default: "24" },
  ],
  "image-compressor": [{ key: "quality", label: "Compression Quality", type: "range", min: 15, max: 95, step: 1, unit: "%", default: "70" }],
  "svg-to-png": [{ key: "scale", label: "Raster Scale Factor", type: "range", min: 1, max: 6, step: 0.5, unit: "×", default: "2" }],
  "watermark-id-photos": [
    { key: "text", label: "Watermark Text", type: "text", default: "FOR VERIFICATION ONLY" },
    {
      key: "layout",
      label: "Pattern Layout",
      type: "select",
      options: [
        { value: "tiled", label: "Tiled Grid (Anti-Tamper)" },
        { value: "center", label: "Single Center Stamp" },
      ],
      default: "tiled",
    },
    { key: "opacity", label: "Opacity", type: "range", min: 0.1, max: 0.9, step: 0.05, default: "0.35" },
    { key: "size", label: "Font Size", type: "range", min: 16, max: 80, step: 2, unit: "px", default: "34" },
    { key: "color", label: "Ink Color", type: "color", default: "#ffffff" },
  ],
  "resize-rotate-flip": [
    { key: "width", label: "Width (px, 0 = auto)", type: "number", min: 0, max: 10000, default: "0" },
    { key: "height", label: "Height (px, 0 = auto)", type: "number", min: 0, max: 10000, default: "0" },
    {
      key: "fit",
      label: "Aspect Ratio Fit",
      type: "select",
      options: [
        { value: "inside", label: "Keep Aspect Ratio" },
        { value: "cover", label: "Crop to Cover" },
        { value: "fill", label: "Stretch to Exact Size" },
      ],
      default: "inside",
    },
    {
      key: "rotate",
      label: "Rotate",
      type: "select",
      options: [
        { value: "0", label: "0° (None)" },
        { value: "90", label: "90° Clockwise" },
        { value: "180", label: "180°" },
        { value: "270", label: "270° Clockwise" },
      ],
      default: "0",
    },
    {
      key: "flip",
      label: "Flip Vertical",
      type: "select",
      options: [
        { value: "false", label: "No" },
        { value: "true", label: "Yes" },
      ],
      default: "false",
    },
    {
      key: "flop",
      label: "Flip Horizontal",
      type: "select",
      options: [
        { value: "false", label: "No" },
        { value: "true", label: "Yes" },
      ],
      default: "false",
    },
  ],
  "blur-mosaic": [
    {
      key: "mode",
      label: "Privacy Effect",
      type: "select",
      options: [
        { value: "blur", label: "Gaussian Blur" },
        { value: "mosaic", label: "Pixel Mosaic" },
      ],
      default: "blur",
    },
    { key: "sigma", label: "Blur Strength", type: "range", min: 1, max: 40, step: 1, default: "10" },
    { key: "block", label: "Mosaic Block Size", type: "range", min: 4, max: 48, step: 2, unit: "px", default: "14" },
  ],
  "exif-view-remove": [
    {
      key: "mode",
      label: "Operation",
      type: "select",
      options: [
        { value: "remove", label: "Strip All EXIF & GPS Metadata" },
        { value: "view", label: "Inspect & Export EXIF Report (JSON)" },
      ],
      default: "remove",
    },
  ],
  "crop-id-photo": [
    {
      key: "preset",
      label: "Official ID / Passport Spec (300 DPI)",
      type: "select",
      options: [
        { value: "passport35x45", label: "International Passport (3.5 × 4.5 cm)" },
        { value: "us2x2", label: "US Passport / Visa (2 × 2 in)" },
        { value: "schengen35x45", label: "Schengen Visa (35 × 45 mm)" },
        { value: "uk35x45", label: "UK Passport (35 × 45 mm)" },
        { value: "china33x48", label: "China Visa (33 × 48 mm)" },
        { value: "india35x35", label: "India Visa (35 × 35 mm)" },
      ],
      default: "passport35x45",
    },
  ],
  "pdf-to-jpg": [{ key: "scale", label: "Render Resolution", type: "range", min: 1, max: 3, step: 0.5, unit: "×", default: "2" }],
  "pdf-to-png": [{ key: "scale", label: "Render Resolution", type: "range", min: 1, max: 3, step: 0.5, unit: "×", default: "2" }],
  "split-pdf": [
    { key: "range", label: "Page Range (blank or 'all', or e.g. 1-2, 4)", type: "text", default: "" },
    {
      key: "mode",
      label: "Output Style",
      type: "select",
      options: [
        { value: "separate", label: "Separate PDF per Page (ZIP)" },
        { value: "extract", label: "Extract Range into One PDF" },
      ],
      default: "separate",
    },
  ],
  "rotate-pdf": [
    {
      key: "angle",
      label: "Rotation Angle",
      type: "select",
      options: [
        { value: "90", label: "90° Clockwise" },
        { value: "180", label: "180° Upside Down" },
        { value: "270", label: "270° (90° Counter-Clockwise)" },
      ],
      default: "90",
    },
  ],
  "watermark-pdf": [
    { key: "text", label: "Watermark Text", type: "text", default: "CONFIDENTIAL" },
    {
      key: "orientation",
      label: "Angle",
      type: "select",
      options: [
        { value: "diagonal", label: "Diagonal (45°)" },
        { value: "horizontal", label: "Horizontal (0°)" },
      ],
      default: "diagonal",
    },
    { key: "opacity", label: "Opacity", type: "range", min: 0.05, max: 0.85, step: 0.05, default: "0.22" },
    { key: "size", label: "Font Size", type: "range", min: 16, max: 96, step: 2, unit: "pt", default: "48" },
  ],
  "page-numbers-pdf": [
    {
      key: "position",
      label: "Placement",
      type: "select",
      options: [
        { value: "bottom-center", label: "Bottom Center" },
        { value: "bottom-right", label: "Bottom Right" },
        { value: "bottom-left", label: "Bottom Left" },
        { value: "top-center", label: "Top Center" },
        { value: "top-right", label: "Top Right" },
      ],
      default: "bottom-center",
    },
    {
      key: "format",
      label: "Number Format",
      type: "select",
      options: [
        { value: "page-of", label: "Page 1 of N" },
        { value: "slash", label: "1 / N" },
        { value: "number", label: "1" },
      ],
      default: "page-of",
    },
  ],
  "sign-pdf": [
    { key: "page", label: "Target Page Number (1-based)", type: "number", min: 1, max: 999, default: "1" },
    {
      key: "placement",
      label: "Signature Position",
      type: "select",
      options: [
        { value: "bottom-right", label: "Bottom Right" },
        { value: "bottom-left", label: "Bottom Left" },
        { value: "bottom-center", label: "Bottom Center" },
      ],
      default: "bottom-right",
    },
    { key: "w", label: "Signature Width", type: "range", min: 80, max: 320, step: 10, unit: "pt", default: "180" },
  ],
  "mp4-to-mp3": [
    {
      key: "quality",
      label: "MP3 Audio Bitrate",
      type: "select",
      options: [
        { value: "128", label: "128 kbps (Compact)" },
        { value: "192", label: "192 kbps (Standard)" },
        { value: "320", label: "320 kbps (Studio)" },
      ],
      default: "192",
    },
  ],
  "wav-to-mp3": [
    {
      key: "quality",
      label: "MP3 Audio Bitrate",
      type: "select",
      options: [
        { value: "128", label: "128 kbps" },
        { value: "192", label: "192 kbps" },
        { value: "320", label: "320 kbps (Studio)" },
      ],
      default: "320",
    },
  ],
  "m4a-to-mp3": [
    {
      key: "quality",
      label: "MP3 Audio Bitrate",
      type: "select",
      options: [
        { value: "128", label: "128 kbps" },
        { value: "192", label: "192 kbps" },
        { value: "320", label: "320 kbps (Studio)" },
      ],
      default: "192",
    },
  ],
  "mp4-to-gif": [
    { key: "fps", label: "Frame Rate", type: "range", min: 5, max: 24, step: 1, unit: " FPS", default: "12" },
    { key: "width", label: "Max Width", type: "range", min: 240, max: 960, step: 40, unit: "px", default: "480" },
    { key: "colors", label: "Adaptive Colors", type: "range", min: 32, max: 256, step: 32, default: "128" },
  ],
  "video-compressor": [
    { key: "crf", label: "Compression CRF (Higher = Smaller)", type: "range", min: 20, max: 38, step: 1, default: "28" },
  ],
  "json-formatter": [
    {
      key: "mode",
      label: "Output Style",
      type: "select",
      options: [
        { value: "format", label: "Beautify (2 Spaces)" },
        { value: "format4", label: "Beautify (4 Spaces)" },
        { value: "minify", label: "Minify (Compact)" },
      ],
      default: "format",
    },
  ],
  "xlsx-to-pdf": [
    {
      key: "orientation",
      label: "Page Orientation",
      type: "select",
      options: [
        { value: "landscape", label: "Landscape A4 (Recommended for tables)" },
        { value: "portrait", label: "Portrait A4" },
      ],
      default: "landscape",
    },
  ],
  "xlsx-to-docx": [
    {
      key: "sheets",
      label: "Worksheets to Include",
      type: "select",
      options: [
        { value: "all", label: "All Worksheets (One Section per Sheet)" },
        { value: "first", label: "First Worksheet Only" },
      ],
      default: "all",
    },
    {
      key: "orientation",
      label: "Page Orientation",
      type: "select",
      options: [
        { value: "auto", label: "Auto (Landscape for wide tables)" },
        { value: "landscape", label: "Landscape A4" },
        { value: "portrait", label: "Portrait A4" },
      ],
      default: "auto",
    },
  ],
  "xlsx-to-json": [
    {
      key: "sheets",
      label: "Sheet Selection",
      type: "select",
      options: [
        { value: "first", label: "First Sheet (Array)" },
        { value: "all", label: "All Sheets (Keyed Object)" },
      ],
      default: "first",
    },
  ],
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface OrganizePageItem {
  id: string;
  pageNumber: number;
  rotate: number;
}

interface CompletedState {
  primary: ClientFileOutput;
  gallery?: ClientFileOutput[];
  textPreview?: string;
  htmlPreview?: string;
  inputBytes: number;
  outputBytes: number;
}

export function ToolRunner({ tool }: { tool: Tool }) {
  const { user, openAuthModal } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const watermarkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const watermarkImgRef = useRef<HTMLImageElement | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [completed, setCompleted] = useState<CompletedState | null>(null);
  const [signaturePng, setSignaturePng] = useState("");
  const [pdfPageCount, setPdfPageCount] = useState<number>(0);
  const [orgPages, setOrgPages] = useState<OrganizePageItem[]>([]);

  const specs = OPTIONS[tool.slug] ?? [];
  const [opts, setOpts] = useState<Record<string, string>>(() =>
    Object.fromEntries(specs.map((o) => [o.key, o.default]))
  );

  // Reset state if tool changes
  useEffect(() => {
    setFiles([]);
    setError("");
    setCompleted(null);
    setSignaturePng("");
    setPdfPageCount(0);
    setOrgPages([]);
    setOpts(Object.fromEntries((OPTIONS[tool.slug] ?? []).map((o) => [o.key, o.default])));
  }, [tool.slug]);

  // Clean up object URLs on unmount / replacement
  useEffect(() => {
    return () => {
      if (completed) {
        URL.revokeObjectURL(completed.primary.url);
        completed.gallery?.forEach((g) => URL.revokeObjectURL(g.url));
      }
    };
  }, [completed]);

  // Inspect PDF pages when uploading to sign-pdf or organize-pdf
  useEffect(() => {
    if (!files.length) return;
    if (tool.slug === "organize-pdf" || tool.slug === "sign-pdf") {
      inspectPdfPageCountClient(files[0])
        .then((count) => {
          setPdfPageCount(count);
          if (tool.slug === "organize-pdf") {
            setOrgPages(
              Array.from({ length: count }, (_, i) => ({
                id: `${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
                pageNumber: i + 1,
                rotate: 0,
              }))
            );
          }
        })
        .catch(() => {
          setPdfPageCount(0);
        });
    }
  }, [files, tool.slug]);

  // Live canvas preview for watermark-id-photos
  useEffect(() => {
    if (tool.slug !== "watermark-id-photos" || !files.length) return;
    const url = URL.createObjectURL(files[0]);
    const img = new Image();
    img.onload = () => {
      watermarkImgRef.current = img;
      if (watermarkCanvasRef.current) {
        drawWatermarkToCanvas(watermarkCanvasRef.current, img, {
          text: opts.text ?? "FOR VERIFICATION ONLY",
          opacity: parseFloat(opts.opacity ?? "0.35"),
          size: parseInt(opts.size ?? "34", 10),
          color: opts.color ?? "#ffffff",
          layout: opts.layout === "center" ? "center" : "tiled",
          angle: -30,
        });
      }
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, tool.slug]);

  useEffect(() => {
    if (tool.slug !== "watermark-id-photos" || !watermarkImgRef.current || !watermarkCanvasRef.current) return;
    drawWatermarkToCanvas(watermarkCanvasRef.current, watermarkImgRef.current, {
      text: opts.text ?? "FOR VERIFICATION ONLY",
      opacity: parseFloat(opts.opacity ?? "0.35"),
      size: parseInt(opts.size ?? "34", 10),
      color: opts.color ?? "#ffffff",
      layout: opts.layout === "center" ? "center" : "tiled",
      angle: -30,
    });
  }, [opts, tool.slug]);

  const totalInputBytes = useMemo(
    () => files.reduce((sum, f) => sum + f.size, 0),
    [files]
  );

  function addFiles(incoming: FileList | File[]) {
    const arr = Array.from(incoming);
    if (!arr.length) return;
    setError("");
    setCompleted(null);
    if (tool.multi) {
      setFiles((prev) => [...prev, ...arr]);
    } else {
      setFiles([arr[0]]);
    }
  }

  async function loadSample() {
    setSampleBusy(true);
    setError("");
    try {
      const sampleFiles = await generateSampleFilesForTool(tool.slug);
      setFiles(sampleFiles);
      setCompleted(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create sample file");
    } finally {
      setSampleBusy(false);
    }
  }

  function triggerDownload(item: ClientFileOutput) {
    const a = document.createElement("a");
    a.href = item.url;
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function resetAll() {
    setFiles([]);
    setCompleted(null);
    setError("");
    setSignaturePng("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function runConversion() {
    if (!files.length) {
      setError("Please select at least one file.");
      return;
    }
    if (tool.slug === "sign-pdf" && !signaturePng) {
      setError("Please draw or type your signature on the pad first.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      // 1) Pure client-side PDF to JPG / PNG (PDF.js Canvas — zero server upload!)
      if (tool.slug === "pdf-to-jpg" || tool.slug === "pdf-to-png") {
        const fmt = tool.slug === "pdf-to-jpg" ? "jpg" : "png";
        const scale = parseFloat(opts.scale ?? "2");
        const rendered = await renderPdfPagesClient(files[0], fmt, scale);
        if (!rendered.length) throw new Error("No pages rendered from PDF.");

        if (rendered.length === 1) {
          setCompleted({
            primary: rendered[0],
            gallery: rendered,
            inputBytes: totalInputBytes,
            outputBytes: rendered[0].blob.size,
          });
        } else {
          const zipEntries = await Promise.all(
            rendered.map(async (r) => ({
              name: r.name,
              bytes: new Uint8Array(await r.blob.arrayBuffer()),
            }))
          );
          const zipBlob = buildClientZip(zipEntries);
          const base = files[0].name.replace(/\.[^.]+$/, "") || "pages";
          const zipOut: ClientFileOutput = {
            name: `${base}-${fmt}-pages.zip`,
            blob: zipBlob,
            mime: "application/zip",
            url: URL.createObjectURL(zipBlob),
          };
          setCompleted({
            primary: zipOut,
            gallery: rendered,
            inputBytes: totalInputBytes,
            outputBytes: zipBlob.size,
          });
        }
        return;
      }

      // 2) Pure client-side Watermark ID & Photos (100% browser Canvas)
      if (tool.slug === "watermark-id-photos") {
        const out = await watermarkImageClient(files[0], {
          text: opts.text ?? "FOR VERIFICATION ONLY",
          opacity: parseFloat(opts.opacity ?? "0.35"),
          size: parseInt(opts.size ?? "34", 10),
          color: opts.color ?? "#ffffff",
          layout: opts.layout === "center" ? "center" : "tiled",
          angle: -30,
        });
        setCompleted({
          primary: out,
          inputBytes: totalInputBytes,
          outputBytes: out.blob.size,
        });
        return;
      }

      // 3) Server-side zero-retention conversion API
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      for (const [k, v] of Object.entries(opts)) form.append(k, v);
      if (tool.slug === "sign-pdf") {
        form.append("signaturePng", signaturePng);
      }
      if (tool.slug === "organize-pdf" && orgPages.length) {
        form.append(
          "order",
          orgPages.map((p) => (p.rotate ? `${p.pageNumber}:${p.rotate}` : `${p.pageNumber}`)).join(",")
        );
      }
      if (tool.slug === "unzip-files") {
        form.append("responseMode", "json");
      }

      const res = await fetch(`/api/convert/${tool.slug}`, {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Conversion failed (HTTP ${res.status})`);
      }

      // Handle structured extracted files for unzip-files
      const ct = res.headers.get("Content-Type") ?? "";
      if (tool.slug === "unzip-files" && ct.includes("application/json")) {
        const payload = (await res.json()) as {
          files: { name: string; size: number; dataBase64: string }[];
        };
        const extracted: ClientFileOutput[] = payload.files.map((item) => {
          const binStr = atob(item.dataBase64);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          const blob = new Blob([bytes], { type: "application/octet-stream" });
          return {
            name: item.name,
            blob,
            mime: "application/octet-stream",
            url: URL.createObjectURL(blob),
          };
        });
        const totalExtracted = extracted.reduce((s, x) => s + x.blob.size, 0);
        const primary =
          extracted.length === 1
            ? extracted[0]
            : {
                name: `${files[0].name.replace(/\.zip$/i, "")}-extracted.zip`,
                blob: files[0],
                mime: "application/zip",
                url: URL.createObjectURL(files[0]),
              };
        setCompleted({
          primary,
          gallery: extracted,
          inputBytes: totalInputBytes,
          outputBytes: totalExtracted,
        });
        return;
      }

      const blob = await res.blob();
      const dispo = res.headers.get("Content-Disposition") ?? "";
      const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(dispo);
      const plainMatch = /filename="([^"]+)"/i.exec(dispo);
      const outName = utf8Match
        ? decodeURIComponent(utf8Match[1])
        : plainMatch
          ? plainMatch[1]
          : `${tool.slug}-output`;
      const outMime = blob.type || ct || "application/octet-stream";

      let textPreview: string | undefined;
      let htmlPreview: string | undefined;
      if (
        outMime.includes("json") ||
        outMime.includes("csv") ||
        outMime.includes("svg") ||
        outMime.includes("html") ||
        /\.(json|csv|txt|svg|html)$/i.test(outName)
      ) {
        const txt = await blob.text();
        textPreview = txt.slice(0, 12000);
        if (outMime.includes("html") || outName.toLowerCase().endsWith(".html")) {
          htmlPreview = txt;
        }
      }

      const output: ClientFileOutput = {
        name: outName,
        blob,
        mime: outMime,
        url: URL.createObjectURL(blob),
      };

      setCompleted({
        primary: output,
        textPreview,
        htmlPreview,
        inputBytes: totalInputBytes,
        outputBytes: blob.size,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Conversion failed. Please check your file and try again.");
    } finally {
      setBusy(false);
    }
  }

  const deltaPct = useMemo(() => {
    if (!completed || completed.inputBytes <= 0) return null;
    return Math.round(((completed.outputBytes - completed.inputBytes) / completed.inputBytes) * 100);
  }, [completed]);

  const isPrimaryImage =
    completed &&
    (completed.primary.mime.startsWith("image/") ||
      /\.(png|jpe?g|webp|gif|svg)$/i.test(completed.primary.name));
  const isPrimaryAudio =
    completed && (completed.primary.mime.startsWith("audio/") || /\.mp3$/i.test(completed.primary.name));
  const isPrimaryVideo =
    completed && (completed.primary.mime.startsWith("video/") || /\.mp4$/i.test(completed.primary.name));

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        multiple={tool.multi}
        accept={tool.accept}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
        }}
      />

      {/* STATE 3: PROCESS COMPLETE */}
      {completed ? (
        <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#27272a] dark:bg-[#18181b]">
          {/* Subtle confetti burst */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 overflow-hidden" aria-hidden="true">
            {[
              { left: "12%", color: "bg-indigo-500", delay: "0ms" },
              { left: "26%", color: "bg-emerald-500", delay: "120ms" },
              { left: "41%", color: "bg-amber-400", delay: "60ms" },
              { left: "58%", color: "bg-pink-500", delay: "180ms" },
              { left: "73%", color: "bg-sky-400", delay: "90ms" },
              { left: "86%", color: "bg-indigo-400", delay: "150ms" },
            ].map((p, idx) => (
              <span
                key={idx}
                className={`absolute top-2 h-2 w-2 rounded-sm animate-confetti ${p.color}`}
                style={{ left: p.left, animationDelay: p.delay }}
              />
            ))}
          </div>

          {/* Header */}
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Process Complete ✨
                  </h2>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => openAuthModal("signin")}
                      className="rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-600 transition hover:bg-indigo-500/20 dark:text-indigo-400"
                    >
                      ✦ Sign In for 5× Quotas
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {tool.mode === "client"
                    ? "Output verified and generated 100% locally inside your browser."
                    : "Output verified and streamed directly with zero disk retention."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-300 dark:hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Convert Another
            </button>
          </div>

          {/* Stats Strip */}
          <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 dark:border-[#27272a] dark:bg-[#09090b]">
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                OUTPUT FILE
              </p>
              <p className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-900 dark:text-white">
                {completed.primary.name}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                OUTPUT SIZE
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                {formatBytes(completed.outputBytes)}
              </p>
            </div>
            <div className="flex items-center gap-2 sm:justify-end">
              <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                {formatBytes(completed.inputBytes)} →{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {formatBytes(completed.outputBytes)}
                </strong>
              </span>
              {deltaPct !== null && (
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    deltaPct <= 0
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-slate-200 text-slate-700 dark:bg-[#27272a] dark:text-zinc-300"
                  }`}
                >
                  {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                </span>
              )}
            </div>
          </div>

          {/* Smart Output Preview */}
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <Eye className="h-3.5 w-3.5 text-indigo-500" />
                STREAM PREVIEW
              </span>
              {completed.textPreview && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(completed.textPreview ?? "");
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-indigo-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400 dark:hover:text-white"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copied" : "Copy Text"}
                </button>
              )}
            </div>

            {/* Extracted ZIP Explorer */}
            {tool.slug === "unzip-files" && completed.gallery && (
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 dark:divide-[#27272a] dark:border-[#27272a] dark:bg-[#09090b]">
                {completed.gallery.map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Archive className="h-4 w-4 shrink-0 text-sky-500" />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-medium text-slate-900 dark:text-white">
                          {item.name}
                        </p>
                        <p className="font-mono text-[10px] text-slate-500 dark:text-zinc-500">
                          {formatBytes(item.blob.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerDownload(item)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Multi-page PDF Image Gallery */}
            {(tool.slug === "pdf-to-jpg" || tool.slug === "pdf-to-png") && completed.gallery && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {completed.gallery.map((page) => (
                  <div
                    key={page.name}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-[#27272a] dark:bg-[#09090b]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={page.url}
                      alt={page.name}
                      className="h-48 w-full bg-white object-contain p-2"
                    />
                    <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 dark:border-[#27272a]">
                      <span className="truncate font-mono text-[11px] text-slate-600 dark:text-zinc-300">
                        {page.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerDownload(page)}
                        className="shrink-0 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Single Image Preview */}
            {isPrimaryImage && tool.slug !== "pdf-to-jpg" && tool.slug !== "pdf-to-png" && (
              <div className="flex max-h-96 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-[#27272a] dark:bg-[#09090b]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={completed.primary.url}
                  alt={completed.primary.name}
                  className="max-h-80 rounded-lg object-contain shadow-md"
                />
              </div>
            )}

            {/* Audio / Video Preview */}
            {isPrimaryAudio && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#27272a] dark:bg-[#09090b]">
                <audio controls src={completed.primary.url} className="w-full" />
              </div>
            )}
            {isPrimaryVideo && (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-[#27272a]">
                <video controls src={completed.primary.url} className="mx-auto max-h-80 w-full" />
              </div>
            )}

            {/* HTML Live Preview */}
            {completed.htmlPreview && (
              <iframe
                title="HTML Output Preview"
                sandbox=""
                srcDoc={completed.htmlPreview}
                className="h-64 w-full rounded-xl border border-slate-200 bg-white dark:border-[#27272a]"
              />
            )}

            {/* Formatted Text / JSON / CSV / EXIF Preview */}
            {completed.textPreview && !completed.htmlPreview && !isPrimaryImage && (
              <pre className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-200">
                {completed.textPreview}
              </pre>
            )}

            {/* Document/Binary confirmation card */}
            {!isPrimaryImage &&
              !isPrimaryAudio &&
              !isPrimaryVideo &&
              !completed.textPreview &&
              tool.slug !== "unzip-files" &&
              tool.slug !== "pdf-to-jpg" &&
              tool.slug !== "pdf-to-png" && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-6 py-10 text-center dark:border-[#27272a] dark:bg-[#09090b]">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileCheck2 className="h-6 w-6" />
                  </div>
                  <p className="mt-3 font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {completed.primary.name}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                    Ready for instant download ({formatBytes(completed.outputBytes)}).
                  </p>
                </div>
              )}
          </div>

          {/* Primary Download Button */}
          {tool.slug !== "unzip-files" && (
            <button
              type="button"
              onClick={() => triggerDownload(completed.primary)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              <Download className="h-4 w-4" />
              <span>Download {completed.primary.name}</span>
            </button>
          )}
        </div>
      ) : files.length === 0 ? (
        /* STATE 1: DROPZONE */
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-14 text-center transition ${
            dragging
              ? "border-indigo-500 bg-indigo-500/5"
              : "border-slate-300 bg-white hover:border-indigo-400 dark:border-[#27272a] dark:bg-[#18181b] dark:hover:border-indigo-500/50"
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-indigo-600 shadow-sm dark:border-[#27272a] dark:bg-[#09090b] dark:text-indigo-400">
            <CloudUpload className="h-6 w-6" />
          </div>

          <h2 className="mt-4 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Drop your {tool.extensions[0]?.replace(".", "") || "source"} {tool.multi ? "files" : "file"} here
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-zinc-400">
            {tool.mode === "client"
              ? "Runs 100% locally inside your browser using Canvas / PDF.js."
              : "Processed per request in ephemeral memory with zero disk retention."}
          </p>

          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
            {tool.extensions.map((ext) => (
              <span
                key={ext}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-400"
              >
                {ext}
              </span>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              Select {tool.multi ? "Files" : "File"}
            </button>

            {hasSampleForTool(tool.slug) && (
              <button
                type="button"
                disabled={sampleBusy}
                onClick={loadSample}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-300 dark:hover:border-indigo-500/40 dark:hover:text-white"
              >
                {sampleBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                )}
                Try Sample File
              </button>
            )}
          </div>
        </div>
      ) : (
        /* STATE 2: FILE LOADED & STREAM PARAMETERS */
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#27272a] dark:bg-[#18181b]">
          {/* Loaded File List */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-[#27272a]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <FileIcon className="h-4 w-4" />
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                  {files.length === 1 ? files[0].name : `${files.length} files queued`}
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-500">
                  {formatBytes(totalInputBytes)}
                  {pdfPageCount > 0 ? ` · ${pdfPageCount} pages detected` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {tool.multi && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 dark:border-[#27272a] dark:bg-[#09090b] dark:text-zinc-300"
                >
                  + Add More
                </button>
              )}
              <button
                type="button"
                onClick={resetAll}
                className="text-xs font-medium text-indigo-600 underline hover:text-indigo-500 dark:text-indigo-400"
              >
                Change file
              </button>
            </div>
          </div>

          {/* Multi-file reorderable queue */}
          {tool.multi && files.length > 0 && (
            <div className="mt-4 space-y-2">
              {files.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#27272a] dark:bg-[#09090b]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      #{idx + 1}
                    </span>
                    <span className="truncate font-mono text-xs text-slate-800 dark:text-zinc-200">
                      {f.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">
                      ({formatBytes(f.size)})
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...files];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        setFiles(copy);
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-[#27272a]"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      onClick={() => {
                        const copy = [...files];
                        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                        setFiles(copy);
                      }}
                      className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-[#27272a]"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-slate-500 hover:bg-red-500/10 hover:text-red-500"
                      aria-label="Remove file"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Live Watermark Canvas Preview */}
          {tool.slug === "watermark-id-photos" && (
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-3 text-center dark:border-[#27272a] dark:bg-[#09090b]">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-500">
                LIVE CLIENT-SIDE WATERMARK PREVIEW
              </p>
              <canvas
                ref={watermarkCanvasRef}
                className="mx-auto max-h-72 max-w-full rounded-lg shadow"
              />
            </div>
          )}

          {/* Interactive Signature Pad for sign-pdf */}
          {tool.slug === "sign-pdf" && (
            <div className="mt-4 space-y-2">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                DRAW OR TYPE YOUR SIGNATURE
              </p>
              <SignaturePad onChange={setSignaturePng} />
            </div>
          )}

          {/* Interactive Visual Page Organizer for organize-pdf */}
          {tool.slug === "organize-pdf" && orgPages.length > 0 && (
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  VISUAL PAGE MANAGER ({orgPages.length} PAGES)
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setOrgPages(
                      Array.from({ length: pdfPageCount }, (_, i) => ({
                        id: `${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
                        pageNumber: i + 1,
                        rotate: 0,
                      }))
                    )
                  }
                  className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Reset Order
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {orgPages.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#27272a] dark:bg-[#09090b]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        Page {p.pageNumber}
                      </span>
                      {p.rotate !== 0 && (
                        <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                          {p.rotate}°
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        title="Move left"
                        onClick={() => {
                          const c = [...orgPages];
                          [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]];
                          setOrgPages(c);
                        }}
                        className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[10px] disabled:opacity-30 dark:border-[#27272a] dark:bg-[#18181b]"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={idx === orgPages.length - 1}
                        title="Move right"
                        onClick={() => {
                          const c = [...orgPages];
                          [c[idx + 1], c[idx]] = [c[idx], c[idx + 1]];
                          setOrgPages(c);
                        }}
                        className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[10px] disabled:opacity-30 dark:border-[#27272a] dark:bg-[#18181b]"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        title="Rotate 90°"
                        onClick={() => {
                          const c = [...orgPages];
                          c[idx] = { ...c[idx], rotate: (c[idx].rotate + 90) % 360 };
                          setOrgPages(c);
                        }}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-indigo-500 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-300"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Duplicate page"
                        onClick={() => {
                          const c = [...orgPages];
                          c.splice(idx + 1, 0, {
                            ...p,
                            id: `${p.pageNumber}-${Math.random().toString(36).slice(2, 6)}`,
                          });
                          setOrgPages(c);
                        }}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-emerald-500 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-300"
                      >
                        <CopyPlus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={orgPages.length <= 1}
                        title="Delete page"
                        onClick={() => setOrgPages(orgPages.filter((_, i) => i !== idx))}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-red-500 disabled:opacity-30 dark:border-[#27272a] dark:bg-[#18181b] dark:text-zinc-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stream Parameters */}
          {specs.length > 0 && (
            <div className="mt-5 space-y-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                STREAM PARAMETERS
              </p>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {specs.map((s) => (
                  <div
                    key={s.key}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#27272a] dark:bg-[#09090b]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                        {s.label}
                      </label>
                      {s.type === "range" && (
                        <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {opts[s.key] ?? s.default}
                          {s.unit ?? ""}
                        </span>
                      )}
                    </div>

                    {s.type === "range" ? (
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        step={s.step ?? 1}
                        value={opts[s.key] ?? s.default}
                        onChange={(e) => setOpts({ ...opts, [s.key]: e.target.value })}
                        className="mt-2 w-full cursor-pointer"
                      />
                    ) : s.type === "select" ? (
                      <select
                        value={opts[s.key] ?? s.default}
                        onChange={(e) => setOpts({ ...opts, [s.key]: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#18181b] dark:text-white"
                      >
                        {s.options?.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : s.type === "color" ? (
                      <div className="mt-1.5 flex items-center gap-2">
                        <input
                          type="color"
                          value={opts[s.key] ?? s.default}
                          onChange={(e) => setOpts({ ...opts, [s.key]: e.target.value })}
                          className="h-8 w-12 cursor-pointer rounded border border-slate-200 bg-transparent dark:border-[#27272a]"
                        />
                        <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                          {opts[s.key] ?? s.default}
                        </span>
                      </div>
                    ) : (
                      <input
                        type={s.type === "number" ? "number" : "text"}
                        min={s.min}
                        max={s.max}
                        value={opts[s.key] ?? s.default}
                        onChange={(e) => setOpts({ ...opts, [s.key]: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-[#27272a] dark:bg-[#18181b] dark:text-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={runConversion}
            className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-lg transition disabled:opacity-50 ${
              tool.category === "pdf"
                ? "bg-emerald-600 shadow-emerald-600/25 hover:bg-emerald-500"
                : tool.category === "video"
                  ? "bg-amber-600 shadow-amber-600/25 hover:bg-amber-500"
                  : tool.category === "data"
                    ? "bg-sky-600 shadow-sky-600/25 hover:bg-sky-500"
                    : "bg-indigo-600 shadow-indigo-600/25 hover:bg-indigo-500"
            }`}
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing {files.length > 1 ? `${files.length} files` : "file"}…</span>
              </>
            ) : (
              <span>
                Run {tool.name} ({files.length} {files.length === 1 ? "file" : "files"})
              </span>
            )}
          </button>
        </div>
      )}

      {/* Sandbox / Zero-Retention Privacy Guarantee Strip */}
      <div className="flex flex-col items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center dark:border-[#27272a] dark:bg-[#18181b]">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {tool.mode === "client" ? "Sandbox Privacy Guarantee" : "Zero-Retention Stream Guarantee"}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {tool.mode === "client"
                ? "All conversion operations execute 100% locally inside your browser runtime."
                : "Files are processed in memory per request and immediately purged after download."}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {tool.mode === "client" ? "0 bytes sent to servers" : "0 bytes retained on disk"}
        </span>
      </div>
    </div>
  );
}

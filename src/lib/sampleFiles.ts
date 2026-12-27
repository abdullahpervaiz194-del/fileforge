"use client";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { buildClientZip } from "./clientTools";

const SUPPORTED_SAMPLE_SLUGS = new Set([
  // Image
  "png-to-jpg",
  "png-to-webp",
  "png-to-svg",
  "png-to-favicon",
  "jpg-to-png",
  "jpg-to-webp",
  "jfif-to-jpg",
  "webp-to-jpg",
  "webp-to-png",
  "svg-to-png",
  "image-compressor",
  "watermark-id-photos",
  "crop-id-photo",
  "line-sticker-maker",
  "resize-rotate-flip",
  "blur-mosaic",
  "exif-view-remove",
  // PDF & Office
  "images-to-pdf",
  "jpg-to-pdf",
  "png-to-pdf",
  "merge-pdf",
  "pdf-to-jpg",
  "pdf-to-png",
  "pdf-to-docx",
  "xlsx-to-pdf",
  "xlsx-to-docx",
  "split-pdf",
  "rotate-pdf",
  "sign-pdf",
  "watermark-pdf",
  "page-numbers-pdf",
  "organize-pdf",
  // Audio
  "wav-to-mp3",
  // Data
  "xlsx-to-csv",
  "xlsx-to-json",
  "csv-to-json",
  "csv-to-xlsx",
  "json-to-csv",
  "json-to-xlsx",
  "json-formatter",
  "markdown-to-html",
  "unzip-files",
]);

export function hasSampleForTool(slug: string): boolean {
  return SUPPORTED_SAMPLE_SLUGS.has(slug);
}

async function generateSampleCanvasImage(
  mime: "image/png" | "image/jpeg" | "image/webp",
  filename: string,
  subtitle: string
): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 960, 600);
  grad.addColorStop(0, "#4f46e5");
  grad.addColorStop(0.5, "#7c3aed");
  grad.addColorStop(1, "#ec4899");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 600);

  // Subtle decorative circles
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.arc(190, 140, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(790, 470, 170, 0, Math.PI * 2);
  ctx.fill();

  // Center card
  ctx.fillStyle = "rgba(9, 9, 11, 0.72)";
  ctx.beginPath();
  ctx.roundRect(140, 185, 680, 230, 24);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 44px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("FileForge Sample Asset", 480, 285);

  ctx.fillStyle = "#a5b4fc";
  ctx.font = "500 22px ui-monospace, monospace";
  ctx.fillText(subtitle, 480, 340);

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), mime, 0.92)
  );
  return new File([blob], filename, { type: mime });
}

async function generateSamplePdf(filename = "sample_report.pdf", pages = 2): Promise<File> {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  for (let i = 1; i <= pages; i++) {
    const page = pdf.addPage([595, 842]);
    page.drawRectangle({
      x: 42,
      y: 740,
      width: 511,
      height: 60,
      color: rgb(0.31, 0.27, 0.9),
    });
    page.drawText(`FileForge Sample Document — Page ${i}`, {
      x: 60,
      y: 763,
      size: 18,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText("Quarterly Conversion Benchmark & Privacy Report", {
      x: 48,
      y: 695,
      size: 14,
      font: bold,
      color: rgb(0.1, 0.12, 0.18),
    });
    const lines = [
      `This is page ${i} of an interactive sample PDF generated right inside your browser.`,
      "You can test PDF-to-Word, PDF-to-JPG, Split, Merge, Rotate, Sign, Watermark,",
      "Page Numbering, and Page Organizer instantly with zero external sample uploads.",
      "",
      "Key Highlights:",
      "* Zero-retention memory processing with instant response streaming.",
      "* Crisp vector typography and high-DPI canvas rasterization.",
      "* Dark & light Bento developer UI with Google OAuth support.",
    ];
    let y = 660;
    for (const line of lines) {
      page.drawText(line, { x: 48, y, size: 11, font: regular, color: rgb(0.25, 0.27, 0.32) });
      y -= 20;
    }
  }

  const bytes = await pdf.save();
  return new File([new Uint8Array(bytes)], filename, { type: "application/pdf" });
}

function generateSampleWav(): File {
  const sampleRate = 22050;
  const durationSec = 1.2;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const freq = t < 0.6 ? 440 : 554.37;
    const env = Math.min(1, i / 800) * Math.min(1, (numSamples - i) / 800);
    const val = Math.sin(2 * Math.PI * freq * t) * 0.45 * env;
    view.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }

  return new File([buffer], "sample_tone.wav", { type: "audio/wav" });
}

export async function generateSampleFilesForTool(slug: string): Promise<File[]> {
  switch (slug) {
    case "svg-to-png": {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#10b981"/></linearGradient></defs>
  <rect width="512" height="512" rx="96" fill="url(#g)"/>
  <circle cx="256" cy="210" r="90" fill="#ffffff" fill-opacity="0.9"/>
  <rect x="116" y="330" width="280" height="54" rx="27" fill="#09090b" fill-opacity="0.75"/>
  <text x="256" y="366" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="28" fill="#ffffff">FILEFORGE SVG</text>
</svg>`;
      return [new File([svg], "sample_logo.svg", { type: "image/svg+xml" })];
    }
    case "jpg-to-png":
    case "jpg-to-webp":
    case "jpg-to-pdf":
    case "jfif-to-jpg":
      return [
        await generateSampleCanvasImage(
          "image/jpeg",
          slug === "jfif-to-jpg" ? "sample_photo.jfif" : "sample_photo.jpg",
          "Interactive In-Browser JPEG Sample"
        ),
      ];
    case "webp-to-jpg":
    case "webp-to-png":
      return [
        await generateSampleCanvasImage("image/webp", "sample_graphic.webp", "Interactive WebP Sample"),
      ];
    case "images-to-pdf":
      return [
        await generateSampleCanvasImage("image/png", "slide_1.png", "Page 1 · Sample Slide"),
        await generateSampleCanvasImage("image/jpeg", "slide_2.jpg", "Page 2 · Sample Slide"),
      ];
    case "merge-pdf":
      return [
        await generateSamplePdf("part_one.pdf", 1),
        await generateSamplePdf("part_two.pdf", 2),
      ];
    case "pdf-to-jpg":
    case "pdf-to-png":
    case "pdf-to-docx":
    case "split-pdf":
    case "rotate-pdf":
    case "sign-pdf":
    case "watermark-pdf":
    case "page-numbers-pdf":
    case "organize-pdf":
      return [await generateSamplePdf("sample_document.pdf", 3)];
    case "xlsx-to-docx":
    case "xlsx-to-pdf":
    case "xlsx-to-csv":
    case "xlsx-to-json": {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      const salesSheet = XLSX.utils.json_to_sheet([
        { Product: "FileForge Pro Kit", Region: "North America", Units: 420, Revenue: "$18,900", Growth: "+24%" },
        { Product: "PDF Studio Suite", Region: "Europe", Units: 315, Revenue: "$14,175", Growth: "+19%" },
        { Product: "Media Batch Engine", Region: "Asia-Pacific", Units: 280, Revenue: "$11,200", Growth: "+31%" },
        { Product: "Data Table Pack", Region: "Global", Units: 195, Revenue: "$7,800", Growth: "+15%" },
      ]);
      const summarySheet = XLSX.utils.json_to_sheet([
        { Metric: "Total Units", Value: 1210 },
        { Metric: "Total Revenue", Value: "$52,075" },
        { Metric: "Average Growth", Value: "+22.3%" },
      ]);
      XLSX.utils.book_append_sheet(wb, salesSheet, "Q4 Sales");
      XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");
      const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
      return [
        new File([out], "sample_workbook.xlsx", {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      ];
    }
    case "wav-to-mp3":
      return [generateSampleWav()];
    case "csv-to-json":
    case "csv-to-xlsx": {
      const csv = "id,name,category,conversions,rating\n1,HEIC to JPG,Image,14250,4.9\n2,PDF to Word,PDF,19840,4.9\n3,Video to GIF,Media,11320,4.8\n4,JSON to CSV,Data,8940,4.9\n";
      return [new File([csv], "sample_metrics.csv", { type: "text/csv" })];
    }
    case "json-to-csv":
    case "json-to-xlsx":
    case "json-formatter": {
      const json = JSON.stringify(
        [
          { id: 1, tool: "HEIC to JPG", category: "image", meta: { engine: "libheif", fast: true } },
          { id: 2, tool: "PDF to DOCX", category: "pdf", meta: { engine: "pdfjs", fast: true } },
          { id: 3, tool: "MP4 to GIF", category: "video", meta: { engine: "ffmpeg", fast: true } },
        ],
        null,
        slug === "json-formatter" ? 0 : 2
      );
      return [new File([json], "sample_data.json", { type: "application/json" })];
    }
    case "markdown-to-html": {
      const md = `# FileForge Release Notes\n\nConvert **57 formats** with *zero retention* and instant previews.\n\n> Built for speed, privacy, and crisp Dark & Light themes.\n\n| Module | Engine | Mode |\n| --- | --- | --- |\n| PDF to JPG | PDF.js | 100% Local |\n| PSD to PNG | @webtoon/psd | Zero Retention |\n\n- Dark & Light Mode Toggle\n- Continue with Google OAuth\n- Real-time previews\n`;
      return [new File([md], "release_notes.md", { type: "text/markdown" })];
    }
    case "unzip-files": {
      const enc = new TextEncoder();
      const zipBlob = buildClientZip([
        { name: "README.txt", bytes: enc.encode("Hello from FileForge Sample ZIP Archive!\n") },
        { name: "data/config.json", bytes: enc.encode(JSON.stringify({ app: "FileForge", version: "2.5" }, null, 2)) },
        { name: "notes/summary.md", bytes: enc.encode("# Extracted Successfully\nAll files unpacked safely.\n") },
      ]);
      return [new File([zipBlob], "sample_bundle.zip", { type: "application/zip" })];
    }
    default:
      return [
        await generateSampleCanvasImage("image/png", "sample_artwork.png", "Interactive In-Browser PNG Sample"),
      ];
  }
}

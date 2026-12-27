import { NextResponse } from "next/server";
import { getTool } from "@/lib/tools";
import { guard, validateFiles } from "@/lib/guard";
import { convertImage, convertPdf, convertData, convertMedia, createZip, unzipToFiles } from "@/lib/convert";
import path from "node:path";

export const maxDuration = 300;

const IMAGE_TOOLS = new Set([
  "heic-to-jpg", "heic-to-png", "webp-to-jpg", "webp-to-png", "jpg-to-webp", "png-to-webp",
  "png-to-svg", "svg-to-png", "image-compressor", "jpg-to-png", "png-to-jpg", "jfif-to-jpg",
  "avif-to-jpg", "avif-to-png", "psd-to-png", "psd-to-jpg", "crop-id-photo", "line-sticker-maker",
  "resize-rotate-flip", "blur-mosaic", "exif-view-remove", "png-to-favicon", "watermark-id-photos",
]);
const PDF_TOOLS = new Set([
  "images-to-pdf", "merge-pdf", "pdf-to-jpg", "pdf-to-png", "jpg-to-pdf", "png-to-pdf",
  "split-pdf", "rotate-pdf", "heic-to-pdf", "docx-to-pdf", "pdf-to-docx", "xlsx-to-pdf",
  "xlsx-to-docx", "sign-pdf", "watermark-pdf", "page-numbers-pdf", "organize-pdf",
]);
const MEDIA_TOOLS = new Set([
  "mp4-to-gif", "mp4-to-mp3", "mov-to-mp4", "webm-to-mp4", "mkv-to-mp4",
  "wav-to-mp3", "m4a-to-mp3", "gif-to-mp4", "video-compressor",
]);
const DATA_TOOLS = new Set([
  "xlsx-to-csv", "json-to-csv", "csv-to-xlsx", "json-formatter", "markdown-to-html",
  "csv-to-json", "json-to-xlsx", "xlsx-to-json",
]);

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".zip": "application/zip",
};

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return NextResponse.json({ error: "Tool not found" }, { status: 404 });

  const { error, ctx } = await guard(req, slug);
  if (error) return error;
  void ctx;

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid form data" }, { status: 400 });

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const invalid = validateFiles(files, slug);
  if (invalid) return invalid;

  const opts: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (k !== "files" && typeof v === "string") opts[k] = v;
  }

  try {
    let result;
    if (slug === "unzip-files") {
      result = await unzipToFiles(Buffer.from(await files[0].arrayBuffer()));
    } else if (IMAGE_TOOLS.has(slug)) {
      result = await convertImage(slug, Buffer.from(await files[0].arrayBuffer()), files[0].type, files[0].name, opts);
    } else if (PDF_TOOLS.has(slug)) {
      result = await convertPdf(
        slug,
        await Promise.all(
          files.map(async (f) => ({ buffer: Buffer.from(await f.arrayBuffer()), type: f.type, name: f.name }))
        ),
        opts
      );
    } else if (MEDIA_TOOLS.has(slug)) {
      result = await convertMedia(slug, Buffer.from(await files[0].arrayBuffer()), files[0].name, opts);
    } else if (DATA_TOOLS.has(slug)) {
      result = await convertData(slug, Buffer.from(await files[0].arrayBuffer()), files[0].name, opts);
    } else {
      return NextResponse.json({ error: "Tool handler not available" }, { status: 400 });
    }

    if (slug === "unzip-files" && opts.responseMode === "json") {
      return NextResponse.json({
        files: result.files.map((f) => ({
          name: f.name,
          size: f.buffer.length,
          dataBase64: f.buffer.toString("base64"),
        })),
      });
    }

    if (result.files.length === 1) {
      const f = result.files[0];
      const ext = path.extname(f.name).toLowerCase();
      const asciiName = f.name.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
      return new NextResponse(new Uint8Array(f.buffer), {
        headers: {
          "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream",
          "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        },
      });
    }

    const zipBuf = await createZip(result.files);
    return new NextResponse(new Uint8Array(zipBuf), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${tool.slug}-result.zip"`,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Conversion failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

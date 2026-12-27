import sharp, { type Sharp } from "sharp";
import { PDFDocument, degrees, rgb, StandardFonts } from "pdf-lib";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { writeFile, readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const exec = promisify(execFile);

export interface ConvertResult {
  files: { name: string; buffer: Buffer }[];
}

const ok = (name: string, buffer: Buffer): ConvertResult => ({ files: [{ name, buffer }] });
const many = (files: { name: string; buffer: Buffer }[]): ConvertResult => ({ files });

/** Fallback decoder for flattened 8-bit RGB/RGBA/Grayscale PSDs (raw or PackBits RLE Section 5 composite). */
function decodeFlattenedPsdComposite(buf: Buffer): Sharp | null {
  if (buf.length < 40 || buf.subarray(0, 4).toString("ascii") !== "8BPS") return null;
  const version = buf.readUInt16BE(4);
  if (version !== 1) return null;
  const channels = buf.readUInt16BE(12);
  const height = buf.readUInt32BE(14);
  const width = buf.readUInt32BE(18);
  const depth = buf.readUInt16BE(22);
  const colorMode = buf.readUInt16BE(24);
  if (depth !== 8 || (colorMode !== 3 && colorMode !== 1) || width === 0 || height === 0) return null;

  let offset = 26;
  for (let s = 0; s < 3; s++) {
    if (offset + 4 > buf.length) return null;
    const len = buf.readUInt32BE(offset);
    offset += 4 + len;
  }
  if (offset + 2 > buf.length) return null;
  const compression = buf.readUInt16BE(offset);
  offset += 2;

  const pixelCount = width * height;
  const planes: Uint8Array[] = [];
  const chToRead = Math.min(channels, colorMode === 1 ? 2 : 4);

  if (compression === 0) {
    if (offset + pixelCount * chToRead > buf.length) return null;
    for (let c = 0; c < chToRead; c++) {
      planes.push(buf.subarray(offset + c * pixelCount, offset + (c + 1) * pixelCount));
    }
  } else if (compression === 1) {
    const rowCount = height * channels;
    const rowLengthsOffset = offset;
    offset += rowCount * 2;
    if (offset > buf.length) return null;
    for (let c = 0; c < channels; c++) {
      const plane = new Uint8Array(pixelCount);
      let dst = 0;
      for (let y = 0; y < height; y++) {
        const rowLen = buf.readUInt16BE(rowLengthsOffset + (c * height + y) * 2);
        const rowEnd = Math.min(buf.length, offset + rowLen);
        while (offset < rowEnd && dst < (y + 1) * width) {
          const n = buf.readInt8(offset++);
          if (n >= 0) {
            const count = n + 1;
            for (let k = 0; k < count && offset < rowEnd && dst < pixelCount; k++) {
              plane[dst++] = buf[offset++];
            }
          } else if (n !== -128 && offset < rowEnd) {
            const count = 1 - n;
            const val = buf[offset++];
            for (let k = 0; k < count && dst < pixelCount; k++) plane[dst++] = val;
          }
        }
        offset = rowEnd;
      }
      if (c < chToRead) planes.push(plane);
    }
  } else {
    return null;
  }

  const rgba = Buffer.alloc(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    if (colorMode === 1) {
      const g = planes[0][i];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = planes[1] ? planes[1][i] : 255;
    } else {
      rgba[i * 4] = planes[0][i];
      rgba[i * 4 + 1] = planes[1]?.[i] ?? planes[0][i];
      rgba[i * 4 + 2] = planes[2]?.[i] ?? planes[0][i];
      rgba[i * 4 + 3] = planes[3] ? planes[3][i] : 255;
    }
  }
  return sharp(rgba, { raw: { width, height, channels: 4 } });
}

/* ---------------- image helpers ---------------- */

async function runHeicConvert(input: Buffer, format: "PNG" | "JPEG" = "PNG"): Promise<Buffer> {
  const mod = await import("heic-convert");
  const fn = ((mod as { default?: unknown }).default ?? mod) as (o: {
    buffer: Buffer;
    format: string;
    quality?: number;
  }) => Promise<Buffer | Uint8Array | ArrayBuffer>;
  const out = await fn({ buffer: input, format });
  return Buffer.isBuffer(out) ? out : Buffer.from(out instanceof ArrayBuffer ? new Uint8Array(out) : out);
}

async function decodeAny(input: Buffer, type: string, name: string): Promise<Sharp> {
  const lower = name.toLowerCase();
  const isHeicMagic =
    input.length >= 12 &&
    input.subarray(4, 8).toString("ascii") === "ftyp" &&
    /(heic|heix|hevc|hevx|mif1|msf1)/i.test(input.subarray(8, 12).toString("ascii"));

  if (lower.endsWith(".psd") || type.includes("photoshop")) {
    try {
      const Psd = (await import("@webtoon/psd")).default;
      const ab = new Uint8Array(input).buffer;
      const psd = Psd.parse(ab);
      const rgba = await psd.composite();
      return sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), {
        raw: { width: psd.width, height: psd.height, channels: 4 },
      });
    } catch (err) {
      // Fallback for flattened (0-layer) PSDs whose merged composite lives directly in Section 5 (Image Data)
      const fallback = decodeFlattenedPsdComposite(input);
      if (fallback) return fallback;
      throw new Error(`PSD composite could not be decoded: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (lower.endsWith(".heic") || lower.endsWith(".heif") || type.includes("heic") || type.includes("heif") || isHeicMagic) {
    try {
      const pngBuf = await runHeicConvert(input, "PNG");
      return sharp(pngBuf);
    } catch {
      // Fallback if file is misnamed standard JPEG/PNG/WebP
      return sharp(input, { failOn: "none" });
    }
  }

  if (lower.endsWith(".svg") || type.includes("svg")) {
    return sharp(input, { density: 300 });
  }

  return sharp(input, { failOn: "none" });
}

function baseName(name: string): string {
  return path.basename(name, path.extname(name)) || "file";
}

/** Build a valid multi-size ICO file wrapping PNG frames (Windows Vista+ / modern browser standard). */
function buildIcoFromPngs(entries: { size: number; png: Buffer }[]): Buffer {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  let dataOffset = headerSize;
  const buffers: Buffer[] = [header];

  entries.forEach((entry, idx) => {
    const pos = 6 + idx * 16;
    const dim = entry.size >= 256 ? 0 : entry.size;
    header.writeUInt8(dim, pos);
    header.writeUInt8(dim, pos + 1);
    header.writeUInt8(0, pos + 2); // palette
    header.writeUInt8(0, pos + 3); // reserved
    header.writeUInt16LE(1, pos + 4); // planes
    header.writeUInt16LE(32, pos + 6); // bpp
    header.writeUInt32LE(entry.png.length, pos + 8);
    header.writeUInt32LE(dataOffset, pos + 12);
    dataOffset += entry.png.length;
    buffers.push(entry.png);
  });

  return Buffer.concat(buffers);
}

/** Fast raster-to-SVG vectorizer via color quantization and merged horizontal run paths. */
async function traceImageToSvgBuffer(img: Sharp, colorCountRaw: number): Promise<Buffer> {
  const numColors = Math.max(2, Math.min(32, colorCountRaw));
  const { data, info } = await img
    .clone()
    .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const samples: [number, number, number][] = [];
  const stride = Math.max(1, Math.floor((width * height) / 4000));

  for (let p = 0; p < width * height; p += stride) {
    const idx = p * 4;
    if (data[idx + 3] > 30) {
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }

  const palette: [number, number, number][] = [];
  if (samples.length === 0) {
    palette.push([0, 0, 0]);
  } else {
    const step = Math.max(1, Math.floor(samples.length / numColors));
    for (let i = 0; i < numColors && i * step < samples.length; i++) {
      palette.push([...samples[i * step]]);
    }
    // 3 iterations of k-means clustering
    for (let iter = 0; iter < 3; iter++) {
      const sums = palette.map(() => [0, 0, 0, 0]);
      for (const s of samples) {
        let best = 0;
        let minD = Infinity;
        for (let c = 0; c < palette.length; c++) {
          const dr = s[0] - palette[c][0];
          const dg = s[1] - palette[c][1];
          const db = s[2] - palette[c][2];
          const d = dr * dr + dg * dg + db * db;
          if (d < minD) {
            minD = d;
            best = c;
          }
        }
        sums[best][0] += s[0];
        sums[best][1] += s[1];
        sums[best][2] += s[2];
        sums[best][3] += 1;
      }
      for (let c = 0; c < palette.length; c++) {
        if (sums[c][3] > 0) {
          palette[c] = [
            Math.round(sums[c][0] / sums[c][3]),
            Math.round(sums[c][1] / sums[c][3]),
            Math.round(sums[c][2] / sums[c][3]),
          ];
        }
      }
    }
  }

  const indices = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++) {
    const idx = p * 4;
    if (data[idx + 3] < 20) {
      indices[p] = 255;
      continue;
    }
    let best = 0;
    let minD = Infinity;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    for (let c = 0; c < palette.length; c++) {
      const dr = r - palette[c][0];
      const dg = g - palette[c][1];
      const db = b - palette[c][2];
      const d = dr * dr + dg * dg + db * db;
      if (d < minD) {
        minD = d;
        best = c;
        if (d === 0) break;
      }
    }
    indices[p] = best;
  }

  const paths: string[] = [];
  for (let c = 0; c < palette.length; c++) {
    const cmds: string[] = [];
    for (let y = 0; y < height; y++) {
      let startX = -1;
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        if (indices[rowOffset + x] === c) {
          if (startX === -1) startX = x;
        } else if (startX !== -1) {
          const w = x - startX;
          cmds.push(`M${startX} ${y}h${w}v1h-${w}Z`);
          startX = -1;
        }
      }
      if (startX !== -1) {
        const w = width - startX;
        cmds.push(`M${startX} ${y}h${w}v1h-${w}Z`);
      }
    }
    if (cmds.length > 0) {
      const hex =
        "#" +
        palette[c]
          .map((v) => v.toString(16).padStart(2, "0"))
          .join("");
      paths.push(`<path fill="${hex}" d="${cmds.join(" ")}" />`);
    }
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <g shape-rendering="crispEdges">
    ${paths.join("\n    ")}
  </g>
</svg>\n`;
  return Buffer.from(svg, "utf8");
}

/* ---------------- image conversions ---------------- */

export async function convertImage(
  slug: string,
  input: Buffer,
  type: string,
  name: string,
  opts: Record<string, string>
): Promise<ConvertResult> {
  const base = baseName(name);
  const img = await decodeAny(input, type, name);

  switch (slug) {
    case "heic-to-jpg":
    case "webp-to-jpg":
    case "png-to-jpg":
    case "jfif-to-jpg":
    case "avif-to-jpg":
    case "psd-to-jpg": {
      const q = Math.min(100, Math.max(10, parseInt(opts.quality ?? "90", 10) || 90));
      const buf = await img.flatten({ background: "#ffffff" }).jpeg({ quality: q }).toBuffer();
      return ok(`${base}.jpg`, buf);
    }
    case "heic-to-png":
    case "webp-to-png":
    case "jpg-to-png":
    case "avif-to-png":
    case "psd-to-png": {
      const buf = await img.png().toBuffer();
      return ok(`${base}.png`, buf);
    }
    case "jpg-to-webp":
    case "png-to-webp": {
      const q = Math.min(100, Math.max(10, parseInt(opts.quality ?? "85", 10) || 85));
      const buf = await img.webp({ quality: q }).toBuffer();
      return ok(`${base}.webp`, buf);
    }
    case "png-to-svg": {
      const colors = parseInt(opts.colors ?? "12", 10) || 12;
      const svgBuf = await traceImageToSvgBuffer(img, colors);
      return ok(`${base}.svg`, svgBuf);
    }
    case "image-compressor": {
      const q = Math.min(100, Math.max(10, parseInt(opts.quality ?? "70", 10) || 70));
      const meta = await img.metadata();
      let buf: Buffer;
      let ext: string;
      if (meta.format === "png") {
        buf = await img.png({ compressionLevel: 9, palette: true }).toBuffer();
        ext = "png";
      } else if (meta.format === "webp") {
        buf = await img.webp({ quality: q }).toBuffer();
        ext = "webp";
      } else {
        buf = await img.jpeg({ quality: q, mozjpeg: true }).toBuffer();
        ext = "jpg";
      }
      return ok(`${base}-compressed.${ext}`, buf);
    }
    case "svg-to-png": {
      const scale = Math.max(0.25, Math.min(8, parseFloat(opts.scale ?? "2") || 2));
      const baseMeta = await sharp(input, { density: 72 }).metadata();
      const targetWidth = Math.max(16, Math.min(8000, Math.round((baseMeta.width ?? 512) * scale)));
      const density = Math.min(2400, Math.max(72, Math.round(72 * scale * 2)));
      const out = await sharp(input, { density })
        .resize({ width: targetWidth, withoutEnlargement: false })
        .png()
        .toBuffer();
      return ok(`${base}.png`, out);
    }
    case "resize-rotate-flip": {
      const w = parseInt(opts.width ?? "0", 10) || 0;
      const h = parseInt(opts.height ?? "0", 10) || 0;
      let pipeline = img;
      const rot = parseInt(opts.rotate ?? "0", 10) || 0;
      if (rot) pipeline = pipeline.rotate(rot);
      if (opts.flip === "true") pipeline = pipeline.flip();
      if (opts.flop === "true") pipeline = pipeline.flop();
      if (w > 0 || h > 0) {
        pipeline = pipeline.resize({
          width: w > 0 ? w : undefined,
          height: h > 0 ? h : undefined,
          fit: w > 0 && h > 0 ? "fill" : "inside",
        });
      }
      const buf = await pipeline.png().toBuffer();
      return ok(`${base}-edited.png`, buf);
    }
    case "blur-mosaic": {
      const sigma = Math.max(0.3, Math.min(50, parseFloat(opts.sigma ?? "8") || 8));
      const mode = opts.mode ?? "blur";
      const meta = await img.metadata();
      let out: Sharp;
      if (mode === "mosaic") {
        const blockSize = Math.max(4, Math.min(64, parseInt(opts.block ?? "12", 10) || 12));
        const small = await img
          .resize({ width: Math.max(1, Math.round((meta.width ?? 800) / blockSize)) })
          .png()
          .toBuffer();
        out = sharp(small).resize({ width: meta.width ?? 800, kernel: "nearest" });
      } else {
        out = img.blur(sigma);
      }
      return ok(`${base}-${mode}.png`, await out.png().toBuffer());
    }
    case "exif-view-remove": {
      if (opts.mode === "view") {
        const meta = await img.metadata();
        let parsedExif: Record<string, unknown> | null = null;
        if (meta.exif) {
          try {
            const exifReader = (await import("exif-reader")).default;
            parsedExif = exifReader(meta.exif) as Record<string, unknown>;
          } catch {
            parsedExif = { rawBase64: meta.exif.toString("base64") };
          }
        }
        const report = {
          fileName: name,
          format: meta.format ?? null,
          width: meta.width ?? null,
          height: meta.height ?? null,
          space: meta.space ?? null,
          channels: meta.channels ?? null,
          hasAlpha: meta.hasAlpha ?? false,
          orientation: meta.orientation ?? null,
          hasExif: Boolean(meta.exif),
          exif: parsedExif,
        };
        return ok(`${base}-exif.json`, Buffer.from(JSON.stringify(report, null, 2), "utf8"));
      }
      // Sharp strips all EXIF/XMP/IPTC metadata by default when withMetadata() is omitted;
      // .rotate() bakes EXIF orientation into pixels before stripping metadata.
      const meta = await sharp(input, { failOn: "none" }).metadata();
      const basePipe = sharp(input, { failOn: "none" }).rotate();
      if (meta.format === "jpeg") {
        return ok(`${base}-no-exif.jpg`, await basePipe.jpeg({ quality: 95 }).toBuffer());
      }
      if (meta.format === "webp") {
        return ok(`${base}-no-exif.webp`, await basePipe.webp({ quality: 92 }).toBuffer());
      }
      return ok(`${base}-no-exif.png`, await basePipe.png().toBuffer());
    }
    case "crop-id-photo": {
      const presets: Record<string, { w: number; h: number }> = {
        passport35x45: { w: 413, h: 531 }, // 3.5 x 4.5 cm @ 300 DPI
        us2x2: { w: 600, h: 600 },         // 2 x 2 in @ 300 DPI
        china33x48: { w: 390, h: 567 },
        india35x35: { w: 413, h: 413 },
      };
      const presetKey = opts.preset ?? "passport35x45";
      const p = presets[presetKey] ?? presets.passport35x45;
      const buf = await img
        .resize({ width: p.w, height: p.h, fit: "cover", position: "attention" })
        .png()
        .toBuffer();
      return ok(`${base}-${presetKey}.png`, buf);
    }
    case "line-sticker-maker": {
      const buf = await img
        .resize({ width: 370, height: 320, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      return ok(`${base}-line-sticker.png`, buf);
    }
    case "png-to-favicon": {
      const sizes = [16, 32, 48, 96, 180, 192, 512];
      const files: { name: string; buffer: Buffer }[] = [];
      const icoFrames: { size: number; png: Buffer }[] = [];

      for (const s of sizes) {
        const pngBuf = await img.clone().resize({ width: s, height: s, fit: "cover" }).png().toBuffer();
        files.push({ name: `favicon-${s}x${s}.png`, buffer: pngBuf });
        if (s === 180) {
          files.push({ name: "apple-touch-icon.png", buffer: pngBuf });
        }
        if (s === 16 || s === 32 || s === 48) {
          icoFrames.push({ size: s, png: pngBuf });
        }
      }

      const icoBuf = buildIcoFromPngs(icoFrames);
      files.push({ name: "favicon.ico", buffer: icoBuf });

      const html = `<!doctype html>
<html><head>
<meta charset="utf-8">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
<link rel="icon" type="image/png" sizes="512x512" href="/favicon-512x512.png">
<link rel="manifest" href="/site.webmanifest">
</head><body>Favicon package. Copy these files to your site root.</body></html>`;

      files.push({
        name: "site.webmanifest",
        buffer: Buffer.from(
          JSON.stringify(
            {
              name: base,
              short_name: base,
              icons: [
                { src: "/favicon-192x192.png", sizes: "192x192", type: "image/png" },
                { src: "/favicon-512x512.png", sizes: "512x512", type: "image/png" },
              ],
            },
            null,
            2
          )
        ),
      });
      files.push({ name: "favicon.html", buffer: Buffer.from(html) });
      return many(files);
    }
    case "watermark-id-photos": {
      const esc = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      const text = esc((opts.text ?? "FOR VERIFICATION ONLY").slice(0, 80) || "WATERMARK");
      const opacity = Math.min(0.95, Math.max(0.05, parseFloat(opts.opacity ?? "0.35") || 0.35));
      const fontSize = Math.min(140, Math.max(12, parseInt(opts.size ?? "36", 10) || 36));
      const color = /^#[0-9a-fA-F]{3,6}$/.test(opts.color ?? "") ? opts.color : "#ffffff";
      const oriented = await img.rotate().png().toBuffer();
      const meta = await sharp(oriented).metadata();
      const w = meta.width ?? 800;
      const h = meta.height ?? 600;
      const stepX = Math.max(200, fontSize * text.length * 0.65);
      const stepY = Math.max(120, fontSize * 3.5);
      const labels: string[] = [];
      for (let y = -h; y < h * 2; y += stepY) {
        for (let x = -w; x < w * 2; x += stepX) {
          labels.push(
            `<text x="${x}" y="${y}" font-family="sans-serif" font-weight="700" font-size="${fontSize}" fill="${color}" fill-opacity="${opacity}">${text}</text>`
          );
        }
      }
      const svgOverlay = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g transform="rotate(-30 ${w / 2} ${h / 2})">${labels.join("")}</g></svg>`
      );
      const buf = await sharp(oriented)
        .composite([{ input: svgOverlay, top: 0, left: 0 }])
        .png()
        .toBuffer();
      return ok(`${base}-watermarked.png`, buf);
    }
    default:
      throw new Error(`Unknown image tool: ${slug}`);
  }
}

/* ---------------- PDF tools ---------------- */

async function imageToPdfPage(pdf: PDFDocument, input: Buffer, type: string, name: string) {
  const img = await decodeAny(input, type, name);
  const png = await img.png().toBuffer();
  const meta = await sharp(png).metadata();
  const embedded = await pdf.embedPng(png);
  const page = pdf.addPage([meta.width ?? 595, meta.height ?? 842]);
  page.drawImage(embedded, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
}

function parsePageRanges(rangeStr: string, totalPages: number): number[][] {
  const cleaned = rangeStr.trim();
  if (!cleaned) {
    return Array.from({ length: totalPages }, (_, i) => [i]);
  }
  const groups: number[][] = [];
  for (const token of cleaned.split(",")) {
    const part = token.trim();
    if (!part) continue;
    if (part.includes("-")) {
      const [sRaw, eRaw] = part.split("-").map((v) => parseInt(v.trim(), 10));
      if (!Number.isInteger(sRaw) || !Number.isInteger(eRaw)) continue;
      const start = Math.max(1, Math.min(totalPages, Math.min(sRaw, eRaw)));
      const end = Math.max(1, Math.min(totalPages, Math.max(sRaw, eRaw)));
      const arr: number[] = [];
      for (let p = start; p <= end; p++) arr.push(p - 1);
      if (arr.length) groups.push(arr);
    } else {
      const n = parseInt(part, 10);
      if (Number.isInteger(n) && n >= 1 && n <= totalPages) {
        groups.push([n - 1]);
      }
    }
  }
  return groups.length ? groups : Array.from({ length: totalPages }, (_, i) => [i]);
}

function sanitizePdfText(str: string): string {
  // pdf-lib StandardFonts (WinAnsi) cannot encode characters outside basic Latin-1 cleanly
  return str
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, "*")
    .replace(/[^\x20-\xFF]/g, "?");
}

async function convertXlsxBufferToPdf(input: Buffer, orientation: "landscape" | "portrait"): Promise<Buffer> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(input, { type: "buffer", cellDates: true, cellNF: true });
  if (!wb.SheetNames.length) throw new Error("No sheets found in workbook");

  const pdf = await PDFDocument.create();
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageW = orientation === "landscape" ? 842 : 595;
  const pageH = orientation === "landscape" ? 595 : 842;
  const marginX = 28;
  const marginTop = 32;
  const marginBottom = 34;
  const usableW = pageW - marginX * 2;
  const numRegex = /^[+-]?([$€£¥]\s?)?\d{1,3}(,\d{3})*(\.\d+)?%?$|^[+-]?\d+(\.\d+)?%?$/;

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;

    const rawMatrix: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
    const rows = rawMatrix
      .map((r) => r.map((c) => sanitizePdfText(String(c ?? "").trim())))
      .filter((r) => r.some((cell) => cell !== ""));

    let page = pdf.addPage([pageW, pageH]);
    let cursorY = pageH - marginTop;

    const drawSheetTitle = (continued = false) => {
      const heading = sanitizePdfText(`Sheet: ${sheetName}${continued ? " (cont.)" : ""}`);
      page.drawText(heading, {
        x: marginX,
        y: cursorY,
        size: 13,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
      cursorY -= 20;
    };

    drawSheetTitle(false);

    if (rows.length === 0) {
      page.drawText("(Empty worksheet)", { x: marginX, y: cursorY, size: 9, font: fontRegular, color: rgb(0.4, 0.45, 0.5) });
      continue;
    }

    const colCount = Math.max(1, ...rows.map((r) => r.length));
    const normalized = rows.map((r) => {
      const copy = [...r];
      while (copy.length < colCount) copy.push("");
      return copy;
    });

    // Compute proportional column widths from !cols and measured cell lengths
    const sheetCols = sheet["!cols"] ?? [];
    const weights: number[] = [];
    for (let c = 0; c < colCount; c++) {
      let maxLen = 4;
      for (const r of normalized) {
        if (r[c].length > maxLen) maxLen = r[c].length;
      }
      const wch = sheetCols[c]?.wch ?? 0;
      weights.push(Math.max(6, Math.min(40, Math.max(maxLen + 2, wch))));
    }
    const totalW = weights.reduce((a, b) => a + b, 0) || colCount;
    const minColW = Math.min(32, usableW / colCount);
    const rawColWidths = weights.map((w) => Math.max(minColW, (w / totalW) * usableW));
    const colScale = usableW / rawColWidths.reduce((a, b) => a + b, 0);
    const colWidths = rawColWidths.map((w) => w * colScale);

    const avgColW = usableW / colCount;
    const fontSize = avgColW >= 80 ? 8.5 : avgColW >= 55 ? 7.5 : 6.5;
    const padX = 4;
    const lineHeight = fontSize + 3.5;

    // Infer numeric right-alignment per column
    const colAlign: ("left" | "right")[] = [];
    for (let c = 0; c < colCount; c++) {
      let numVotes = 0;
      let txtVotes = 0;
      for (let r = 1; r < normalized.length; r++) {
        const val = normalized[r][c];
        if (!val) continue;
        if (numRegex.test(val)) numVotes++;
        else txtVotes++;
      }
      colAlign.push(numVotes > 0 && numVotes >= txtVotes ? "right" : "left");
    }

    const wrapCell = (text: string, maxW: number, font: typeof fontRegular): string[] => {
      if (!text) return [""];
      const avail = Math.max(12, maxW - padX * 2);
      const words = text.split(/\s+/);
      const lines: string[] = [];
      let cur = "";
      for (const word of words) {
        const candidate = cur ? `${cur} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= avail) {
          cur = candidate;
        } else {
          if (cur) lines.push(cur);
          // Truncate single over-long word if narrower than column
          let w = word;
          while (w.length > 1 && font.widthOfTextAtSize(w, fontSize) > avail) {
            w = w.slice(0, -1);
          }
          cur = w;
        }
      }
      if (cur) lines.push(cur);
      return lines.length ? lines : [""];
    };

    const drawRow = (row: string[], isHeader: boolean, isZebra: boolean, isTotal: boolean) => {
      const font = isHeader || isTotal ? fontBold : fontRegular;
      const wrapped = row.map((cell, c) => wrapCell(cell, colWidths[c], font));
      const maxLines = Math.max(1, ...wrapped.map((l) => l.length));
      const rowH = maxLines * lineHeight + 7;

      if (cursorY - rowH < marginBottom) {
        page = pdf.addPage([pageW, pageH]);
        cursorY = pageH - marginTop;
        drawSheetTitle(true);
        if (!isHeader) {
          drawRow(normalized[0], true, false, false);
        }
      }

      const rowBottomY = cursorY - rowH;

      // Background fill
      if (isHeader) {
        page.drawRectangle({ x: marginX, y: rowBottomY, width: usableW, height: rowH, color: rgb(0.12, 0.25, 0.69) });
      } else if (isTotal) {
        page.drawRectangle({ x: marginX, y: rowBottomY, width: usableW, height: rowH, color: rgb(0.93, 0.95, 1) });
      } else if (isZebra) {
        page.drawRectangle({ x: marginX, y: rowBottomY, width: usableW, height: rowH, color: rgb(0.97, 0.98, 0.99) });
      }

      // Draw cells & borders
      let x = marginX;
      for (let c = 0; c < colCount; c++) {
        const cw = colWidths[c];
        page.drawRectangle({
          x,
          y: rowBottomY,
          width: cw,
          height: rowH,
          borderColor: rgb(0.8, 0.84, 0.88),
          borderWidth: 0.5,
        });

        const lines = wrapped[c];
        const totalTextH = lines.length * lineHeight;
        const align = isHeader ? colAlign[c] : numRegex.test(row[c]) ? "right" : "left";
        const textColor = isHeader ? rgb(1, 1, 1) : rgb(0.12, 0.16, 0.23);

        lines.forEach((line, idx) => {
          const tw = font.widthOfTextAtSize(line, fontSize);
          const tx = align === "right" ? x + cw - padX - tw : x + padX;
          const ty = rowBottomY + (rowH + totalTextH) / 2 - (idx + 1) * lineHeight + 2;
          page.drawText(line, { x: Math.max(x + 2, tx), y: ty, size: fontSize, font, color: textColor });
        });

        x += cw;
      }

      cursorY = rowBottomY;
    };

    normalized.forEach((row, rIdx) => {
      const isHeader = rIdx === 0;
      const isTotal = !isHeader && row.some((c) => /^(grand\s+)?(sub)?total:?$/i.test(c));
      drawRow(row, isHeader, rIdx % 2 === 0, isTotal);
    });
  }

  // Page footer numbering
  const allPages = pdf.getPages();
  allPages.forEach((p, idx) => {
    const label = `Page ${idx + 1} of ${allPages.length}`;
    const tw = fontRegular.widthOfTextAtSize(label, 8);
    p.drawText(label, { x: p.getWidth() - marginX - tw, y: 14, size: 8, font: fontRegular, color: rgb(0.5, 0.55, 0.62) });
  });

  return Buffer.from(await pdf.save());
}

function escapeDocxXml(str: string): string {
  return str
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Convert an Excel workbook (.xlsx/.xls) into a cleanly styled editable Word (.docx) with real OOXML tables. */
async function convertXlsxBufferToDocx(
  input: Buffer,
  opts: { sheets?: string; orientation?: string }
): Promise<Buffer> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(input, { type: "buffer", cellDates: true });
  if (!wb.SheetNames.length) throw new Error("Excel workbook contains no worksheets");

  const targetSheets = opts.sheets === "first" ? [wb.SheetNames[0]] : wb.SheetNames;
  const numRegex = /^[+-]?([$€£¥]?\s*\d{1,3}(,\d{3})*|\d+)(\.\d+)?%?$/;

  let globalMaxCols = 1;
  const parsedSheets = targetSheets.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: false });
    const rows = rawRows
      .map((r) =>
        (Array.isArray(r) ? r : []).map((cell) =>
          cell === null || cell === undefined ? "" : String(cell).trim()
        )
      )
      .filter((r) => r.some((v) => v !== ""));
    const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);
    if (colCount > globalMaxCols) globalMaxCols = colCount;
    return { sheetName, rows, colCount };
  });

  const isLandscape =
    opts.orientation === "landscape"
      ? true
      : opts.orientation === "portrait"
      ? false
      : globalMaxCols > 5;

  // A4 dimensions in twips (1 inch = 1440 twips)
  const pageW = isLandscape ? 16838 : 11906;
  const pageH = isLandscape ? 11906 : 16838;
  const margin = 1080; // 0.75 in
  const usableTwips = pageW - margin * 2;

  const bodyParts: string[] = [];

  parsedSheets.forEach(({ sheetName, rows, colCount }, sheetIdx) => {
    const pageBreakXml = sheetIdx > 0 ? "<w:pageBreakBefore/>" : "";
    bodyParts.push(
      `<w:p><w:pPr>${pageBreakXml}<w:spacing w:before="120" w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="312E81"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t xml:space="preserve">${escapeDocxXml(sheetName)}</w:t></w:r></w:p>`
    );

    if (!rows.length || colCount === 0) {
      bodyParts.push(
        `<w:p><w:r><w:rPr><w:i/><w:color w:val="64748B"/></w:rPr><w:t>(Empty worksheet)</w:t></w:r></w:p>`
      );
      return;
    }

    const normalized = rows.map((r) => {
      const copy = [...r];
      while (copy.length < colCount) copy.push("");
      return copy;
    });

    // Proportional column weights in twips
    const weights: number[] = [];
    for (let c = 0; c < colCount; c++) {
      let maxLen = 5;
      for (const r of normalized) {
        if (r[c].length > maxLen) maxLen = r[c].length;
      }
      weights.push(Math.max(6, Math.min(36, maxLen + 2)));
    }
    const weightSum = weights.reduce((a, b) => a + b, 0) || colCount;
    const colWidths = weights.map((w) => Math.max(600, Math.round((w / weightSum) * usableTwips)));

    // Infer numeric alignment per column
    const colAlign: ("left" | "right")[] = [];
    for (let c = 0; c < colCount; c++) {
      let numVotes = 0;
      let txtVotes = 0;
      for (let r = 1; r < normalized.length; r++) {
        const val = normalized[r][c];
        if (!val) continue;
        if (numRegex.test(val)) numVotes++;
        else txtVotes++;
      }
      colAlign.push(numVotes > 0 && numVotes >= txtVotes ? "right" : "left");
    }

    const fontSz = colCount > 8 ? "16" : colCount > 5 ? "18" : "20"; // half-points (8pt / 9pt / 10pt)
    const gridXml = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");

    const rowsXml = normalized
      .map((row, rIdx) => {
        const isHeader = rIdx === 0;
        const isZebra = !isHeader && rIdx % 2 === 0;
        const trPr = isHeader ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>";
        const fillHex = isHeader ? "1E3A8A" : isZebra ? "F8FAFC" : "FFFFFF";

        const cellsXml = row
          .map((cell, cIdx) => {
            const align = !isHeader && colAlign[cIdx] === "right" ? '<w:jc w:val="right"/>' : '<w:jc w:val="left"/>';
            const rPr = isHeader
              ? `<w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="${fontSz}"/><w:szCs w:val="${fontSz}"/></w:rPr>`
              : `<w:rPr><w:color w:val="18181B"/><w:sz w:val="${fontSz}"/><w:szCs w:val="${fontSz}"/></w:rPr>`;
            return `<w:tc><w:tcPr><w:tcW w:w="${colWidths[cIdx]}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fillHex}"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr>${align}<w:spacing w:before="40" w:after="40"/></w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeDocxXml(cell)}</w:t></w:r></w:p></w:tc>`;
          })
          .join("");

        return `<w:tr>${trPr}${cellsXml}</w:tr>`;
      })
      .join("");

    bodyParts.push(
      `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${gridXml}</w:tblGrid>${rowsXml}</w:tbl>`
    );
    bodyParts.push(`<w:p><w:pPr><w:spacing w:after="120"/></w:pPr></w:p>`);
  });

  const pgSzAttr = isLandscape
    ? `w:w="${pageW}" w:h="${pageH}" w:orient="landscape"`
    : `w:w="${pageW}" w:h="${pageH}"`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyParts.join("")}<w:sectPr><w:pgSz ${pgSzAttr}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;

  return createZip([
    { name: "[Content_Types].xml", buffer: Buffer.from(contentTypesXml, "utf8") },
    { name: "_rels/.rels", buffer: Buffer.from(rootRelsXml, "utf8") },
    { name: "word/_rels/document.xml.rels", buffer: Buffer.from(docRelsXml, "utf8") },
    { name: "word/styles.xml", buffer: Buffer.from(stylesXml, "utf8") },
    { name: "word/document.xml", buffer: Buffer.from(documentXml, "utf8") },
  ]);
}

export async function convertPdf(
  slug: string,
  inputs: { buffer: Buffer; type: string; name: string }[],
  opts: Record<string, string>
): Promise<ConvertResult> {
  const base = baseName(inputs[0].name);

  switch (slug) {
    case "pdf-to-jpg":
    case "pdf-to-png": {
      const { pdfToImages } = await import("./pdfRender");
      const fmt = slug === "pdf-to-jpg" ? "jpg" : "png";
      const pages = await pdfToImages(inputs[0].buffer, fmt);
      return many(pages.map((p, i) => ({ name: `${base}-page-${i + 1}.${fmt}`, buffer: p })));
    }
    case "images-to-pdf":
    case "jpg-to-pdf":
    case "png-to-pdf":
    case "heic-to-pdf": {
      const pdf = await PDFDocument.create();
      for (const f of inputs) await imageToPdfPage(pdf, f.buffer, f.type, f.name);
      const bytes = await pdf.save();
      return ok(`${base || "document"}.pdf`, Buffer.from(bytes));
    }
    case "xlsx-to-pdf": {
      const orientation = opts.orientation === "portrait" ? "portrait" : "landscape";
      const buf = await convertXlsxBufferToPdf(inputs[0].buffer, orientation);
      return ok(`${base}.pdf`, buf);
    }
    case "xlsx-to-docx": {
      const buf = await convertXlsxBufferToDocx(inputs[0].buffer, {
        sheets: opts.sheets,
        orientation: opts.orientation,
      });
      return ok(`${base}.docx`, buf);
    }
    case "merge-pdf": {
      const out = await PDFDocument.create();
      for (const f of inputs) {
        const src = await PDFDocument.load(f.buffer);
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      }
      return ok("merged.pdf", Buffer.from(await out.save()));
    }
    case "split-pdf": {
      const src = await PDFDocument.load(inputs[0].buffer);
      const rawRange = (opts.range ?? opts.ranges ?? "").trim();
      const rangeInput = rawRange.toLowerCase() === "all" ? "" : rawRange;
      const groups = parsePageRanges(rangeInput, src.getPageCount());
      if (opts.mode === "extract") {
        const flat = groups.flat();
        const doc = await PDFDocument.create();
        const copied = await doc.copyPages(src, flat);
        copied.forEach((p) => doc.addPage(p));
        return ok(`${base}-extracted.pdf`, Buffer.from(await doc.save()));
      }
      const files: { name: string; buffer: Buffer }[] = [];
      for (let idx = 0; idx < groups.length; idx++) {
        const doc = await PDFDocument.create();
        const copied = await doc.copyPages(src, groups[idx]);
        copied.forEach((p) => doc.addPage(p));
        const suffix =
          groups[idx].length === 1
            ? `page-${groups[idx][0] + 1}`
            : `pages-${groups[idx][0] + 1}-${groups[idx][groups[idx].length - 1] + 1}`;
        files.push({ name: `${base}-${suffix}.pdf`, buffer: Buffer.from(await doc.save()) });
      }
      return many(files);
    }
    case "rotate-pdf": {
      const doc = await PDFDocument.load(inputs[0].buffer);
      const angle = parseInt(opts.angle ?? "90", 10) || 90;
      for (const page of doc.getPages()) {
        page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      }
      return ok(`${base}-rotated.pdf`, Buffer.from(await doc.save()));
    }
    case "watermark-pdf": {
      const doc = await PDFDocument.load(inputs[0].buffer);
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const text = sanitizePdfText((opts.text ?? "CONFIDENTIAL").slice(0, 80));
      const opacity = Math.min(0.9, Math.max(0.05, parseFloat(opts.opacity ?? "0.2") || 0.2));
      const size = Math.max(10, parseFloat(opts.size ?? "48") || 48);
      const rotateDeg =
        opts.orientation === "horizontal" || parseFloat(opts.diagonal ?? "45") === 0 ? 0 : 45;
      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        const tw = font.widthOfTextAtSize(text, size);
        page.drawText(text, {
          x: (width - tw) / 2,
          y: height / 2,
          size,
          font,
          color: rgb(0.7, 0.7, 0.7),
          opacity,
          rotate: degrees(rotateDeg),
        });
      }
      return ok(`${base}-watermarked.pdf`, Buffer.from(await doc.save()));
    }
    case "page-numbers-pdf": {
      const doc = await PDFDocument.load(inputs[0].buffer);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      const position = opts.position ?? "bottom-center";
      const fmt = opts.format ?? "page-of";
      pages.forEach((page, i) => {
        const { width, height } = page.getSize();
        const label =
          fmt === "slash"
            ? `${i + 1} / ${pages.length}`
            : fmt === "number"
            ? `${i + 1}`
            : `Page ${i + 1} of ${pages.length}`;
        const tw = font.widthOfTextAtSize(label, 10);
        const x = position.includes("right") ? width - tw - 30 : position.includes("left") ? 30 : width / 2 - tw / 2;
        const y = position.includes("top") ? height - 28 : 20;
        page.drawText(label, { x, y, size: 10, font, color: rgb(0.2, 0.2, 0.2) });
      });
      return ok(`${base}-numbered.pdf`, Buffer.from(await doc.save()));
    }
    case "organize-pdf": {
      const src = await PDFDocument.load(inputs[0].buffer);
      const total = src.getPageCount();
      const specs = (opts.order ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((token) => {
          const [pStr, rStr] = token.split(":");
          return { idx: parseInt(pStr, 10) - 1, rot: parseInt(rStr ?? "0", 10) || 0 };
        })
        .filter((x) => Number.isInteger(x.idx) && x.idx >= 0 && x.idx < total);
      const finalSpecs = specs.length ? specs : src.getPageIndices().map((idx) => ({ idx, rot: 0 }));
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, finalSpecs.map((s) => s.idx));
      copied.forEach((p, i) => {
        if (finalSpecs[i].rot) {
          p.setRotation(degrees((p.getRotation().angle + finalSpecs[i].rot) % 360));
        }
        out.addPage(p);
      });
      return ok(`${base}-reordered.pdf`, Buffer.from(await out.save()));
    }
    case "docx-to-pdf": {
      const mammoth = await import("mammoth");
      const { value: html } = await mammoth.convertToHtml({ buffer: inputs[0].buffer });
      const text = sanitizePdfText(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      let page = pdf.addPage([595, 842]);
      let y = 800;
      for (const para of text.split(/(?<=\.)\s+/)) {
        let line = "";
        for (const word of para.split(" ")) {
          if (font.widthOfTextAtSize(line + word, 11) > 515) {
            if (y < 40) {
              page = pdf.addPage([595, 842]);
              y = 800;
            }
            page.drawText(line, { x: 40, y, size: 11, font });
            y -= 16;
            line = "";
          }
          line += word + " ";
        }
        if (line.trim()) {
          if (y < 40) {
            page = pdf.addPage([595, 842]);
            y = 800;
          }
          page.drawText(line, { x: 40, y, size: 11, font });
          y -= 20;
        }
      }
      return ok(`${base}.pdf`, Buffer.from(await pdf.save()));
    }
    case "pdf-to-docx": {
      const { pdfToText } = await import("./pdfRender");
      const text = await pdfToText(inputs[0].buffer);
      const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${text
        .split(/\n+/)
        .map(
          (p) =>
            `<w:p><w:r><w:t xml:space="preserve">${p
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")}</w:t></w:r></w:p>`
        )
        .join("")}</w:body></w:document>`;
      const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
      const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
      const zip = await createZip([
        { name: "[Content_Types].xml", buffer: Buffer.from(ct) },
        { name: "_rels/.rels", buffer: Buffer.from(rels) },
        { name: "word/document.xml", buffer: Buffer.from(xml) },
      ]);
      return ok(`${base}.docx`, zip);
    }
    case "sign-pdf": {
      const doc = await PDFDocument.load(inputs[0].buffer);
      const pngB64 = opts.signaturePng ?? "";
      if (!pngB64) throw new Error("Signature image is required — please draw or type your signature first.");
      const pngBytes = Buffer.from(pngB64.split(",").pop() ?? "", "base64");
      const embedded = await doc.embedPng(pngBytes);
      const pageCount = doc.getPageCount();
      const rawPage = parseInt(opts.page ?? "1", 10);
      const pageIdx = Math.min(pageCount - 1, Math.max(0, Number.isNaN(rawPage) ? 0 : rawPage - 1));
      const page = doc.getPage(pageIdx);
      const { width, height } = page.getSize();
      const targetW = Math.min(width - 40, Math.max(40, parseFloat(opts.w ?? "180") || 180));
      const dims = embedded.scale(targetW / Math.max(1, embedded.width));

      const pos = opts.placement ?? opts.position ?? "bottom-right";
      let x = parseFloat(opts.x ?? "40") || 40;
      let y = parseFloat(opts.y ?? "40") || 40;
      if (pos === "bottom-right") {
        x = Math.max(20, width - dims.width - 40);
        y = 40;
      } else if (pos === "bottom-left") {
        x = 40;
        y = 40;
      } else if (pos === "bottom-center") {
        x = Math.max(20, (width - dims.width) / 2);
        y = 40;
      }

      page.drawImage(embedded, {
        x: Math.max(0, Math.min(width - dims.width, x)),
        y: Math.max(0, Math.min(height - dims.height, y)),
        width: dims.width,
        height: dims.height,
      });
      return ok(`${base}-signed.pdf`, Buffer.from(await doc.save()));
    }
    default:
      throw new Error(`Unknown PDF tool: ${slug}`);
  }
}

/** Minimal ZIP writer (STORE method, no compression) — no bundler interop issues. */
export async function createZip(files: { name: string; buffer: Buffer }[]): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const central: { name: Buffer; crc: number; size: number; offset: number }[] = [];
  let offset = 0;

  const crcTable = (() => {
    const tbl = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tbl[n] = c;
    }
    return tbl;
  })();
  const crc32 = (buf: Buffer): number => {
    let c = 0 ^ -1;
    for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
    return (c ^ -1) >>> 0;
  };

  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const crc = crc32(f.buffer);
    const size = f.buffer.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);      // version needed
    local.writeUInt16LE(0x0800, 6);  // UTF-8 flag
    local.writeUInt16LE(0, 8);       // method: store
    local.writeUInt16LE(0, 10);      // time
    local.writeUInt16LE(0x5285, 12); // date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, f.buffer);
    central.push({ name, crc, size, offset });
    offset += 30 + name.length + size;
  }

  const centralStart = offset;
  for (const e of central) {
    const h = Buffer.alloc(46);
    h.writeUInt32LE(0x02014b50, 0);
    h.writeUInt16LE(20, 4);          // version made by
    h.writeUInt16LE(20, 6);          // version needed
    h.writeUInt16LE(0x0800, 8);
    h.writeUInt16LE(0, 10);
    h.writeUInt16LE(0, 12);
    h.writeUInt16LE(0x5285, 14);
    h.writeUInt32LE(e.crc, 16);
    h.writeUInt32LE(e.size, 20);
    h.writeUInt32LE(e.size, 24);
    h.writeUInt16LE(e.name.length, 28);
    h.writeUInt32LE(e.offset, 42);
    chunks.push(h, e.name);
    offset += 46 + e.name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(offset - centralStart, 12);
  end.writeUInt32LE(centralStart, 16);
  chunks.push(end);
  return Buffer.concat(chunks);
}

/* ---------------- ffmpeg tools (video/audio via bundled ffmpeg-static) ---------------- */

async function resolveFfmpegBinary(): Promise<string> {
  const envPath = process.env.FFMPEG_PATH?.trim();
  if (envPath && existsSync(envPath)) return envPath;

  try {
    const mod = await import("ffmpeg-static");
    const bundled = (mod.default ?? mod) as unknown as string | null;
    if (typeof bundled === "string" && existsSync(bundled)) {
      return bundled;
    }
  } catch {
    // fallback below
  }

  const localBin = path.join(
    process.cwd(),
    "node_modules",
    "ffmpeg-static",
    process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"
  );
  if (existsSync(localBin)) return localBin;

  return "ffmpeg";
}

async function runFfmpeg(dir: string, inputName: string, args: string[], outName: string): Promise<Buffer> {
  const ffmpegBin = await resolveFfmpegBinary();
  await exec(ffmpegBin, ["-y", "-i", inputName, ...args, outName], {
    cwd: dir,
    timeout: 10 * 60_000,
    maxBuffer: 10 * 1024 * 1024,
  });
  return readFile(path.join(dir, outName));
}

export async function convertMedia(
  slug: string,
  input: Buffer,
  name: string,
  opts: Record<string, string>
): Promise<ConvertResult> {
  const base = baseName(name);
  const dir = await mkdtemp(path.join(tmpdir(), "ft-"));
  const ext = (path.extname(name) || ".mp4").toLowerCase();
  const inFile = `in${ext}`;

  try {
    await writeFile(path.join(dir, inFile), input);

    switch (slug) {
      case "mp4-to-mp3":
      case "wav-to-mp3":
      case "m4a-to-mp3": {
        const q = opts.quality === "128" ? "5" : opts.quality === "320" ? "0" : "2";
        const buf = await runFfmpeg(dir, inFile, ["-vn", "-codec:a", "libmp3lame", "-q:a", q], "out.mp3");
        return ok(`${base}.mp3`, buf);
      }
      case "mov-to-mp4":
      case "webm-to-mp4":
      case "mkv-to-mp4": {
        const buf = await runFfmpeg(
          dir,
          inFile,
          ["-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart"],
          "out.mp4"
        );
        return ok(`${base}.mp4`, buf);
      }
      case "gif-to-mp4": {
        const buf = await runFfmpeg(
          dir,
          inFile,
          ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
          "out.mp4"
        );
        return ok(`${base}.mp4`, buf);
      }
      case "mp4-to-gif": {
        const fps = Math.max(5, Math.min(30, parseInt(opts.fps ?? "12", 10) || 12));
        const width = Math.max(64, Math.min(1280, parseInt(opts.width ?? "480", 10) || 480));
        const colors = Math.min(256, Math.max(16, parseInt(opts.colors ?? "128", 10) || 128));
        const buf = await runFfmpeg(
          dir,
          inFile,
          [
            "-vf",
            `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=${colors}[p];[s1][p]paletteuse`,
            "-loop",
            "0",
          ],
          "out.gif"
        );
        return ok(`${base}.gif`, buf);
      }
      case "video-compressor": {
        const crf = Math.max(18, Math.min(40, parseInt(opts.crf ?? "28", 10) || 28));
        const softwareArgs = [
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-crf",
          String(crf),
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "96k",
          "-movflags",
          "+faststart",
        ];
        if (process.platform === "darwin") {
          try {
            const buf = await runFfmpeg(
              dir,
              inFile,
              ["-c:v", "h264_videotoolbox", "-b:v", "2M", "-c:a", "aac", "-movflags", "+faststart"],
              "out.mp4"
            );
            return ok(`${base}-compressed.mp4`, buf);
          } catch {
            // fallback to software x264
          }
        }
        const buf = await runFfmpeg(dir, inFile, softwareArgs, "out.mp4");
        return ok(`${base}-compressed.mp4`, buf);
      }
      default:
        throw new Error(`Unknown media tool: ${slug}`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/* ---------------- data tools ---------------- */

export async function convertData(
  slug: string,
  input: Buffer,
  name: string,
  opts: Record<string, string>
): Promise<ConvertResult> {
  const XLSX = await import("xlsx");
  const base = baseName(name);

  switch (slug) {
    case "xlsx-to-csv": {
      const wb = XLSX.read(input, { type: "buffer" });
      const files: { name: string; buffer: Buffer }[] = [];
      for (const sheet of wb.SheetNames) {
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sheet]);
        files.push({ name: `${sheet || "sheet"}.csv`, buffer: Buffer.from(csv, "utf8") });
      }
      return many(files);
    }
    case "json-to-csv": {
      const data = JSON.parse(input.toString("utf8"));
      const arr = Array.isArray(data) ? data : [data];
      if (!arr.length) throw new Error("JSON array is empty");
      const flat = arr.map((item) => flattenDataRow(item));
      const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(flat));
      return ok(`${base}.csv`, Buffer.from(csv, "utf8"));
    }
    case "csv-to-xlsx": {
      const text = input.toString("utf8").replace(/^\uFEFF/, "");
      const wb = XLSX.read(text, { type: "string" });
      const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
      return ok(`${base}.xlsx`, out);
    }
    case "csv-to-json": {
      const text = input.toString("utf8").replace(/^\uFEFF/, "");
      const wb = XLSX.read(text, { type: "string" });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      return ok(`${base}.json`, Buffer.from(JSON.stringify(rows, null, 2), "utf8"));
    }
    case "json-to-xlsx": {
      const data = JSON.parse(input.toString("utf8"));
      const arr = Array.isArray(data) ? data : [data];
      if (!arr.length) throw new Error("JSON array is empty");
      const flat = arr.map((item) => flattenDataRow(item));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flat), "Sheet1");
      const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
      return ok(`${base}.xlsx`, out);
    }
    case "xlsx-to-json": {
      const wb = XLSX.read(input, { type: "buffer" });
      if (!wb.SheetNames.length) throw new Error("Workbook contains no sheets");
      if (opts.sheets === "all" && wb.SheetNames.length > 1) {
        const all: Record<string, unknown[]> = {};
        for (const s of wb.SheetNames) {
          all[s] = XLSX.utils.sheet_to_json(wb.Sheets[s]);
        }
        return ok(`${base}.json`, Buffer.from(JSON.stringify(all, null, 2), "utf8"));
      }
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      return ok(`${base}.json`, Buffer.from(JSON.stringify(rows, null, 2), "utf8"));
    }
    case "json-formatter": {
      const parsed = JSON.parse(input.toString("utf8"));
      const minified = opts.mode === "minify";
      const spaces = minified ? 0 : opts.mode === "format4" ? 4 : 2;
      return ok(
        `${base}.${minified ? "min.json" : "formatted.json"}`,
        Buffer.from(JSON.stringify(parsed, null, spaces))
      );
    }
    case "markdown-to-html": {
      const md = input.toString("utf8");
      const html = mdToHtml(md);
      const safeTitle = base.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return ok(
        `${base}.html`,
        Buffer.from(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>
  body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; max-width: 780px; margin: 2.5rem auto; padding: 0 1.25rem; line-height: 1.65; color: #18181b; }
  pre { background: #18181b; color: #fafafa; padding: 1rem; border-radius: 0.5rem; overflow-x: auto; }
  code { font-family: ui-monospace, monospace; background: #f4f4f5; padding: 0.15rem 0.35rem; border-radius: 0.25rem; font-size: 0.9em; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #6366f1; margin: 1rem 0; padding: 0.25rem 1rem; color: #52525b; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #e4e4e7; padding: 0.5rem 0.75rem; text-align: left; }
  th { background: #f4f4f5; }
</style>
</head>
<body>
${html}
</body>
</html>
`)
      );
    }
    default:
      throw new Error(`Unknown data tool: ${slug}`);
  }
}

function flattenDataRow(
  obj: unknown,
  prefix = ""
): Record<string, string | number | boolean | null> {
  if (obj === null || typeof obj !== "object") {
    return { [prefix || "value"]: (obj as string | number | boolean | null) ?? null };
  }
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v === null || v === undefined) {
      out[key] = "";
    } else if (Array.isArray(v)) {
      out[key] = JSON.stringify(v);
    } else if (typeof v === "object") {
      Object.assign(out, flattenDataRow(v, key));
    } else {
      out[key] = v as string | number | boolean;
    }
  }
  return out;
}

function renderInlineMd(raw: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc(raw)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function mdToHtml(md: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = md.split(/\r?\n/);
  let html = "";
  let inCode = false;
  let listType: "ul" | "ol" | null = null;
  let inTable = false;

  const closeList = () => {
    if (listType) {
      html += `</${listType}>\n`;
      listType = null;
    }
  };
  const closeTable = () => {
    if (inTable) {
      html += "</tbody></table>\n";
      inTable = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      closeList();
      closeTable();
      html += inCode ? "</code></pre>\n" : "<pre><code>";
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      html += esc(line) + "\n";
      continue;
    }
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      closeList();
      closeTable();
      html += "<hr>\n";
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      closeList();
      closeTable();
      html += `<h${h[1].length}>${renderInlineMd(h[2])}</h${h[1].length}>\n`;
      continue;
    }
    const bq = /^\s*>\s?(.*)$/.exec(line);
    if (bq) {
      closeList();
      closeTable();
      html += `<blockquote><p>${renderInlineMd(bq[1])}</p></blockquote>\n`;
      continue;
    }
    if (
      line.includes("|") &&
      !inTable &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1])
    ) {
      closeList();
      const headers = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      html += `<table><thead><tr>${headers.map((c) => `<th>${renderInlineMd(c)}</th>`).join("")}</tr></thead><tbody>\n`;
      inTable = true;
      i++;
      continue;
    }
    if (inTable) {
      if (line.includes("|") && line.trim()) {
        const cols = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        html += `<tr>${cols.map((c) => `<td>${renderInlineMd(c)}</td>`).join("")}</tr>\n`;
        continue;
      } else {
        closeTable();
      }
    }
    const ul = /^\s*[-*+]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+\.\s+(.*)$/.exec(line);
    if (ul) {
      if (listType !== "ul") {
        closeList();
        html += "<ul>\n";
        listType = "ul";
      }
      html += `  <li>${renderInlineMd(ul[1])}</li>\n`;
      continue;
    }
    if (ol) {
      if (listType !== "ol") {
        closeList();
        html += "<ol>\n";
        listType = "ol";
      }
      html += `  <li>${renderInlineMd(ol[1])}</li>\n`;
      continue;
    }
    closeList();
    if (!line.trim()) continue;
    html += `<p>${renderInlineMd(line)}</p>\n`;
  }
  closeList();
  closeTable();
  if (inCode) html += "</code></pre>\n";
  return html;
}

export async function unzipToFiles(zip: Buffer): Promise<ConvertResult> {
  const unzipper = await import("unzipper");
  const directory = await unzipper.Open.buffer(zip);
  const files: { name: string; buffer: Buffer }[] = [];
  const usedNames = new Set<string>();
  for (const entry of directory.files) {
    if (entry.type === "Directory") continue;
    if (entry.path.startsWith("__MACOSX/") || entry.path.endsWith("/.DS_Store")) continue;
    const parts = entry.path
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .split("/")
      .filter((seg) => seg && seg !== "." && seg !== "..");
    if (!parts.length) continue;
    const leaf = parts[parts.length - 1];
    if (leaf.startsWith("._")) continue;
    let safeName = parts.join("/");
    if (usedNames.has(safeName)) {
      const ext = path.extname(safeName);
      const stem = safeName.slice(0, safeName.length - ext.length);
      let n = 2;
      while (usedNames.has(`${stem}-${n}${ext}`)) n++;
      safeName = `${stem}-${n}${ext}`;
    }
    usedNames.add(safeName);
    const buf = await entry.buffer();
    files.push({ name: safeName, buffer: buf });
  }
  if (!files.length) throw new Error("ZIP archive contains no extractable files");
  return many(files);
}

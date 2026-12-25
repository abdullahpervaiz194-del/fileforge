"use client";

import { PDFDocument } from "pdf-lib";

export interface ClientFileOutput {
  name: string;
  blob: Blob;
  mime: string;
  url: string;
}

/** Pure browser STORE ZIP creator (zero external ZIP dependency). */
export function buildClientZip(entries: { name: string; bytes: Uint8Array }[]): Blob {
  const encoder = new TextEncoder();
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
    }
    return (c ^ 0xffffffff) >>> 0;
  };

  const chunks: Uint8Array[] = [];
  const central: { nameBytes: Uint8Array; crc: number; size: number; offset: number }[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBytes = encoder.encode(e.name);
    const crc = crc32(e.bytes);
    const size = e.bytes.length;
    const local = new Uint8Array(30);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true);
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0x5285, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, size, true);
    dv.setUint32(22, size, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);

    chunks.push(local, nameBytes, e.bytes);
    central.push({ nameBytes, crc, size, offset });
    offset += 30 + nameBytes.length + size;
  }

  const centralStart = offset;
  for (const c of central) {
    const h = new Uint8Array(46);
    const dv = new DataView(h.buffer);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dv.setUint16(8, 0x0800, true);
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0, true);
    dv.setUint16(14, 0x5285, true);
    dv.setUint32(16, c.crc, true);
    dv.setUint32(20, c.size, true);
    dv.setUint32(24, c.size, true);
    dv.setUint16(28, c.nameBytes.length, true);
    dv.setUint32(42, c.offset, true);
    chunks.push(h, c.nameBytes);
    offset += 46 + c.nameBytes.length;
  }

  const end = new Uint8Array(22);
  const edv = new DataView(end.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, central.length, true);
  edv.setUint16(10, central.length, true);
  edv.setUint32(12, offset - centralStart, true);
  edv.setUint32(16, centralStart, true);
  chunks.push(end);

  const totalLen = chunks.reduce((sum, ch) => sum + ch.length, 0);
  const merged = new Uint8Array(totalLen);
  let pos = 0;
  for (const ch of chunks) {
    merged.set(ch, pos);
    pos += ch.length;
  }
  return new Blob([merged], { type: "application/zip" });
}

/** Render every PDF page to JPG or PNG 100% locally in the browser using PDF.js. */
export async function renderPdfPagesClient(
  file: File,
  format: "jpg" | "png",
  scale = 2
): Promise<ClientFileOutput[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const base = file.name.replace(/\.[^.]+$/, "") || "document";
  const mime = format === "jpg" ? "image/jpeg" : "image/png";
  const safeScale = Math.max(1, Math.min(4, scale || 2));
  const outputs: ClientFileOutput[] = [];

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: safeScale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");

    if (format === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))),
        mime,
        format === "jpg" ? 0.92 : undefined
      );
    });

    outputs.push({
      name: `${base}-page-${i}.${format}`,
      blob,
      mime,
      url: URL.createObjectURL(blob),
    });
  }

  await doc.cleanup();
  return outputs;
}

export interface WatermarkOptions {
  text: string;
  opacity: number;
  size: number;
  color: string;
  layout: "tiled" | "center";
  angle: number;
}

/** Render watermarked image directly on HTML5 Canvas (100% offline). */
export async function drawWatermarkToCanvas(
  canvas: HTMLCanvasElement,
  imgEl: HTMLImageElement,
  opts: WatermarkOptions
): Promise<void> {
  const w = imgEl.naturalWidth || 800;
  const h = imgEl.naturalHeight || 600;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(imgEl, 0, 0, w, h);

  const label = (opts.text || "FOR VERIFICATION ONLY").slice(0, 80);
  const scaleFactor = Math.max(0.6, Math.min(3, w / 900));
  const fontPx = Math.round(Math.max(12, Math.min(120, opts.size || 32)) * scaleFactor);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.95, opts.opacity || 0.35));
  ctx.fillStyle = opts.color || "#ffffff";
  ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 4;

  const rad = ((opts.angle ?? -30) * Math.PI) / 180;

  if (opts.layout === "center") {
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.fillText(label, 0, 0);
  } else {
    const metrics = ctx.measureText(label);
    const stepX = Math.max(180 * scaleFactor, metrics.width + 90 * scaleFactor);
    const stepY = Math.max(110 * scaleFactor, fontPx * 3.4);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    const diag = Math.hypot(w, h);
    for (let y = -diag; y <= diag; y += stepY) {
      for (let x = -diag; x <= diag; x += stepX) {
        ctx.fillText(label, x, y);
      }
    }
  }
  ctx.restore();
}

export async function watermarkImageClient(
  file: File,
  opts: WatermarkOptions
): Promise<ClientFileOutput> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not decode image in browser"));
      img.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    await drawWatermarkToCanvas(canvas, imgEl, opts);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Failed to export watermarked PNG"))),
        "image/png"
      );
    });
    const base = file.name.replace(/\.[^.]+$/, "") || "photo";
    return {
      name: `${base}-watermarked.png`,
      blob,
      mime: "image/png",
      url: URL.createObjectURL(blob),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Read PDF page count right in the browser for Sign PDF & Organize PDF UIs. */
export async function inspectPdfPageCountClient(file: File): Promise<number> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

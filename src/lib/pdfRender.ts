import sharp from "sharp";

/**
 * Pure-Node PDF rendering & text extraction using `unpdf` + `@napi-rs/canvas`.
 * Requires zero system binaries (no `pdftoppm` or `pdftotext` needed).
 */
export async function pdfToImages(pdf: Buffer, format: "jpg" | "png", scale = 2): Promise<Buffer[]> {
  const { getDocumentProxy, renderPageAsImage } = await import("unpdf");
  const canvasImport = () => import("@napi-rs/canvas");
  const doc = await getDocumentProxy(new Uint8Array(pdf));

  try {
    const out: Buffer[] = [];
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const pngArrayBuffer = await renderPageAsImage(doc, pageNum, {
        canvasImport,
        scale,
      });
      const pngBuf = Buffer.from(pngArrayBuffer);
      if (format === "jpg") {
        const jpgBuf = await sharp(pngBuf)
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: 90 })
          .toBuffer();
        out.push(jpgBuf);
      } else {
        out.push(pngBuf);
      }
    }
    return out;
  } finally {
    const cleanup = doc as { destroy?: () => Promise<void> };
    if (typeof cleanup.destroy === "function") {
      await cleanup.destroy().catch(() => {});
    }
  }
}

/** Extract structured text across all pages of a PDF using `unpdf` (no `pdftotext` binary needed). */
export async function pdfToText(pdf: Buffer): Promise<string> {
  const { extractText } = await import("unpdf");
  const { text } = await extractText(new Uint8Array(pdf), { mergePages: false });
  return Array.isArray(text) ? text.join("\n\n") : String(text ?? "");
}

import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "xlsx";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { TOOLS } from "../src/lib/tools";
import {
  convertData,
  convertImage,
  convertMedia,
  convertPdf,
  createZip,
  unzipToFiles,
} from "../src/lib/convert";

const exec = promisify(execFile);

/** Build a genuine valid uncompressed 16x16 RGB PSD binary (8BPS spec). */
function buildMinimalPsd(width = 16, height = 16): Buffer {
  const header = Buffer.alloc(26);
  header.write("8BPS", 0, "ascii");
  header.writeUInt16BE(1, 4);      // version 1
  header.writeUInt16BE(3, 12);     // 3 channels (RGB)
  header.writeUInt32BE(height, 14);
  header.writeUInt32BE(width, 18);
  header.writeUInt16BE(8, 22);     // 8 bits per channel
  header.writeUInt16BE(3, 24);     // Color mode: RGB = 3

  const zero4 = Buffer.alloc(4, 0); // ColorModeData, ImageResources, LayerAndMask lengths = 0
  const compression = Buffer.alloc(2, 0); // 0 = Raw image data
  const channelSize = width * height;
  const r = Buffer.alloc(channelSize, 99);
  const g = Buffer.alloc(channelSize, 102);
  const b = Buffer.alloc(channelSize, 241);

  return Buffer.concat([header, zero4, zero4, zero4, compression, r, g, b]);
}

async function buildSamplePdf(pageCount = 2): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i++) {
    const page = pdf.addPage([400, 500]);
    page.drawText(`FileForge Test Page ${i}`, {
      x: 40,
      y: 420,
      size: 18,
      font,
      color: rgb(0.1, 0.1, 0.2),
    });
    page.drawText("Automated end-to-end converter verification suite.", {
      x: 40,
      y: 380,
      size: 12,
      font,
      color: rgb(0.2, 0.2, 0.3),
    });
  }
  return Buffer.from(await pdf.save());
}

async function buildSampleDocx(): Promise<Buffer> {
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello “FileForge” — Unicode &amp; Entities Test • 2026</w:t></w:r></w:p><w:p><w:r><w:t>Second paragraph verifying clean PDF pagination.</w:t></w:r></w:p></w:body></w:document>`;
  return createZip([
    { name: "[Content_Types].xml", buffer: Buffer.from(ct) },
    { name: "_rels/.rels", buffer: Buffer.from(rels) },
    { name: "word/document.xml", buffer: Buffer.from(doc) },
  ]);
}

function buildSampleXlsx(): Buffer {
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet([
    { Name: "Alice", Role: "Engineer", Score: 98 },
    { Name: "Bob", Role: "Designer", Score: 95 },
  ]);
  const ws2 = XLSX.utils.json_to_sheet([{ Metric: "Latency", Value: "12ms" }]);
  XLSX.utils.book_append_sheet(wb, ws1, "Team");
  XLSX.utils.book_append_sheet(wb, ws2, "Stats");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

const isPng = (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isJpg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isWebp = (b: Buffer) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP";
const isPdf = (b: Buffer) => b.subarray(0, 5).toString("ascii") === "%PDF-";
const isZip = (b: Buffer) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isIco = (b: Buffer) => b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00;
const isGif = (b: Buffer) => b.subarray(0, 6).toString("ascii").startsWith("GIF8");
const isMp4 = (b: Buffer) => b.subarray(4, 8).toString("ascii") === "ftyp";
const isMp3 = (b: Buffer) =>
  b.subarray(0, 3).toString("ascii") === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);

test("Tool registry has 58 unique tools across all 4 categories", () => {
  assert.equal(TOOLS.length, 58);
  const slugs = new Set(TOOLS.map((t) => t.slug));
  assert.equal(slugs.size, TOOLS.length);
});

test("All 23 Image Converters succeed and emit valid outputs", async () => {
  const pngBuf = await sharp({
    create: { width: 120, height: 80, channels: 4, background: { r: 99, g: 102, b: 241, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const jpgBuf = await sharp(pngBuf).jpeg({ quality: 90 }).toBuffer();
  const webpBuf = await sharp(pngBuf).webp({ quality: 85 }).toBuffer();
  const avifBuf = await sharp(pngBuf).avif({ quality: 60 }).toBuffer();
  const svgBuf = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#4f46e5"/></svg>`
  );
  const psdBuf = buildMinimalPsd(24, 24);

  // Verify JPG -> PNG actually returns PNG (fixes original fallthrough bug!)
  const jpgToPng = await convertImage("jpg-to-png", jpgBuf, "image/jpeg", "photo.jpg", {});
  assert.equal(jpgToPng.files[0].name, "photo.png");
  assert.ok(isPng(jpgToPng.files[0].buffer), "jpg-to-png must output valid PNG");

  const pngToJpg = await convertImage("png-to-jpg", pngBuf, "image/png", "pic.png", { quality: "85" });
  assert.ok(isJpg(pngToJpg.files[0].buffer));

  const webpToJpg = await convertImage("webp-to-jpg", webpBuf, "image/webp", "a.webp", {});
  assert.ok(isJpg(webpToJpg.files[0].buffer));

  const webpToPng = await convertImage("webp-to-png", webpBuf, "image/webp", "a.webp", {});
  assert.ok(isPng(webpToPng.files[0].buffer));

  const jpgToWebp = await convertImage("jpg-to-webp", jpgBuf, "image/jpeg", "a.jpg", {});
  assert.ok(isWebp(jpgToWebp.files[0].buffer));

  const pngToWebp = await convertImage("png-to-webp", pngBuf, "image/png", "a.png", {});
  assert.ok(isWebp(pngToWebp.files[0].buffer));

  const pngToSvg = await convertImage("png-to-svg", pngBuf, "image/png", "icon.png", { detail: "48" });
  assert.ok(pngToSvg.files[0].buffer.toString("utf8").includes("<svg"));

  const svgToPng = await convertImage("svg-to-png", svgBuf, "image/svg+xml", "logo.svg", { scale: "2" });
  assert.ok(isPng(svgToPng.files[0].buffer));
  const svgMeta = await sharp(svgToPng.files[0].buffer).metadata();
  assert.equal(svgMeta.width, 256);

  const compressed = await convertImage("image-compressor", jpgBuf, "image/jpeg", "big.jpg", { quality: "60" });
  assert.ok(isJpg(compressed.files[0].buffer));

  const jfifToJpg = await convertImage("jfif-to-jpg", jpgBuf, "image/jpeg", "win.jfif", {});
  assert.equal(jfifToJpg.files[0].name, "win.jpg");
  assert.ok(isJpg(jfifToJpg.files[0].buffer));

  const avifToJpg = await convertImage("avif-to-jpg", avifBuf, "image/avif", "next.avif", {});
  assert.ok(isJpg(avifToJpg.files[0].buffer));

  const avifToPng = await convertImage("avif-to-png", avifBuf, "image/avif", "next.avif", {});
  assert.ok(isPng(avifToPng.files[0].buffer));

  const psdToPng = await convertImage("psd-to-png", psdBuf, "image/vnd.adobe.photoshop", "design.psd", {});
  assert.ok(isPng(psdToPng.files[0].buffer));
  const psdMeta = await sharp(psdToPng.files[0].buffer).metadata();
  assert.equal(psdMeta.width, 24);

  const psdToJpg = await convertImage("psd-to-jpg", psdBuf, "image/vnd.adobe.photoshop", "design.psd", {});
  assert.ok(isJpg(psdToJpg.files[0].buffer));

  // HEIC fallback/decoder path verification
  const heicToJpg = await convertImage("heic-to-jpg", jpgBuf, "image/heic", "iphone.heic", {});
  assert.ok(isJpg(heicToJpg.files[0].buffer));
  const heicToPng = await convertImage("heic-to-png", pngBuf, "image/heic", "iphone.heic", {});
  assert.ok(isPng(heicToPng.files[0].buffer));

  const idCrop = await convertImage("crop-id-photo", pngBuf, "image/png", "me.png", { preset: "us2x2" });
  const idMeta = await sharp(idCrop.files[0].buffer).metadata();
  assert.equal(idMeta.width, 600);
  assert.equal(idMeta.height, 600);

  const sticker = await convertImage("line-sticker-maker", pngBuf, "image/png", "s.png", {});
  const stickerMeta = await sharp(sticker.files[0].buffer).metadata();
  assert.equal(stickerMeta.width, 370);
  assert.equal(stickerMeta.height, 320);

  const resized = await convertImage("resize-rotate-flip", pngBuf, "image/png", "r.png", {
    width: "60",
    rotate: "90",
    flip: "true",
  });
  assert.ok(isPng(resized.files[0].buffer));

  const blurred = await convertImage("blur-mosaic", pngBuf, "image/png", "b.png", { mode: "blur", sigma: "5" });
  assert.ok(isPng(blurred.files[0].buffer));
  const mosaic = await convertImage("blur-mosaic", pngBuf, "image/png", "b.png", { mode: "mosaic", block: "8" });
  assert.ok(isPng(mosaic.files[0].buffer));

  const exifView = await convertImage("exif-view-remove", jpgBuf, "image/jpeg", "e.jpg", { mode: "view" });
  const exifReport = JSON.parse(exifView.files[0].buffer.toString("utf8"));
  assert.equal(exifReport.format, "jpeg");
  const exifRemove = await convertImage("exif-view-remove", jpgBuf, "image/jpeg", "e.jpg", { mode: "remove" });
  assert.ok(isJpg(exifRemove.files[0].buffer));

  const favicon = await convertImage("png-to-favicon", pngBuf, "image/png", "brand.png", {});
  const icoFile = favicon.files.find((f) => f.name === "favicon.ico");
  const appleIcon = favicon.files.find((f) => f.name === "apple-touch-icon.png");
  assert.ok(icoFile && isIco(icoFile.buffer), "favicon.ico must have valid ICO header");
  assert.ok(appleIcon && isPng(appleIcon.buffer), "apple-touch-icon.png must be included");

  const watermarked = await convertImage("watermark-id-photos", pngBuf, "image/png", "id.png", {
    text: "SAMPLE ONLY",
  });
  assert.ok(isPng(watermarked.files[0].buffer));
});

test("All 17 PDF & Office Converters succeed and emit valid outputs", async () => {
  const pdf2 = await buildSamplePdf(2);
  const pdf1 = await buildSamplePdf(1);
  const pngBuf = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 16, g: 185, b: 129, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const jpgBuf = await sharp(pngBuf).jpeg().toBuffer();
  const docxBuf = await buildSampleDocx();
  const xlsxBuf = buildSampleXlsx();

  // pdf-to-jpg & pdf-to-png (pure Node unpdf + @napi-rs/canvas)
  const pdfToJpg = await convertPdf("pdf-to-jpg", [{ buffer: pdf2, type: "application/pdf", name: "doc.pdf" }], { scale: "1" });
  assert.equal(pdfToJpg.files.length, 2);
  assert.ok(isJpg(pdfToJpg.files[0].buffer));

  const pdfToPng = await convertPdf("pdf-to-png", [{ buffer: pdf2, type: "application/pdf", name: "doc.pdf" }], { scale: "1" });
  assert.equal(pdfToPng.files.length, 2);
  assert.ok(isPng(pdfToPng.files[0].buffer));

  const imagesToPdf = await convertPdf(
    "images-to-pdf",
    [
      { buffer: pngBuf, type: "image/png", name: "1.png" },
      { buffer: jpgBuf, type: "image/jpeg", name: "2.jpg" },
    ],
    {}
  );
  assert.ok(isPdf(imagesToPdf.files[0].buffer));
  assert.equal((await PDFDocument.load(imagesToPdf.files[0].buffer)).getPageCount(), 2);

  const jpgToPdf = await convertPdf("jpg-to-pdf", [{ buffer: jpgBuf, type: "image/jpeg", name: "a.jpg" }], {});
  assert.ok(isPdf(jpgToPdf.files[0].buffer));

  const pngToPdf = await convertPdf("png-to-pdf", [{ buffer: pngBuf, type: "image/png", name: "a.png" }], {});
  assert.ok(isPdf(pngToPdf.files[0].buffer));

  const heicToPdf = await convertPdf("heic-to-pdf", [{ buffer: jpgBuf, type: "image/heic", name: "a.heic" }], {});
  assert.ok(isPdf(heicToPdf.files[0].buffer));

  const merged = await convertPdf(
    "merge-pdf",
    [
      { buffer: pdf2, type: "application/pdf", name: "a.pdf" },
      { buffer: pdf1, type: "application/pdf", name: "b.pdf" },
    ],
    {}
  );
  assert.equal((await PDFDocument.load(merged.files[0].buffer)).getPageCount(), 3);

  const split = await convertPdf("split-pdf", [{ buffer: pdf2, type: "application/pdf", name: "a.pdf" }], {});
  assert.equal(split.files.length, 2);
  assert.ok(isPdf(split.files[0].buffer));

  const rotated = await convertPdf("rotate-pdf", [{ buffer: pdf1, type: "application/pdf", name: "a.pdf" }], { angle: "90" });
  const rotDoc = await PDFDocument.load(rotated.files[0].buffer);
  assert.equal(rotDoc.getPage(0).getRotation().angle, 90);

  const watermarked = await convertPdf("watermark-pdf", [{ buffer: pdf1, type: "application/pdf", name: "a.pdf" }], {
    text: "DRAFT — CONFIDENTIAL",
  });
  assert.ok(isPdf(watermarked.files[0].buffer));

  const numbered = await convertPdf("page-numbers-pdf", [{ buffer: pdf2, type: "application/pdf", name: "a.pdf" }], {
    position: "bottom-right",
    format: "slash",
  });
  assert.ok(isPdf(numbered.files[0].buffer));

  const organized = await convertPdf("organize-pdf", [{ buffer: pdf2, type: "application/pdf", name: "a.pdf" }], {
    order: "2:90,1,2",
  });
  assert.equal((await PDFDocument.load(organized.files[0].buffer)).getPageCount(), 3);

  const docxToPdf = await convertPdf("docx-to-pdf", [{ buffer: docxBuf, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", name: "report.docx" }], {});
  assert.ok(isPdf(docxToPdf.files[0].buffer));

  const xlsxToPdf = await convertPdf("xlsx-to-pdf", [{ buffer: xlsxBuf, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "sheet.xlsx" }], {});
  assert.ok(isPdf(xlsxToPdf.files[0].buffer));

  const xlsxToDocx = await convertPdf(
    "xlsx-to-docx",
    [{ buffer: xlsxBuf, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "sheet.xlsx" }],
    { sheets: "all", orientation: "landscape" }
  );
  assert.equal(xlsxToDocx.files[0].name, "sheet.docx");
  assert.ok(isZip(xlsxToDocx.files[0].buffer));
  const xlsxDocxEntries = await unzipToFiles(xlsxToDocx.files[0].buffer);
  const xlsxDocxXml = xlsxDocxEntries.files.find((f) => f.name === "word/document.xml");
  assert.ok(xlsxDocxXml, "xlsx-to-docx must include word/document.xml");
  const xlsxXmlText = xlsxDocxXml.buffer.toString("utf8");
  assert.ok(xlsxXmlText.includes("<w:tbl>") && xlsxXmlText.includes("Alice") && xlsxXmlText.includes("Stats"));
  const mammoth = await import("mammoth");
  const extracted = await mammoth.extractRawText({ buffer: xlsxToDocx.files[0].buffer });
  assert.ok(extracted.value.includes("Alice") && extracted.value.includes("Latency"));

  const xlsxToDocxFirstOnly = await convertPdf(
    "xlsx-to-docx",
    [{ buffer: xlsxBuf, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: "sheet.xlsx" }],
    { sheets: "first", orientation: "portrait" }
  );
  const firstOnlyText = (await mammoth.extractRawText({ buffer: xlsxToDocxFirstOnly.files[0].buffer })).value;
  assert.ok(firstOnlyText.includes("Alice") && !firstOnlyText.includes("Latency"));

  const pdfToDocx = await convertPdf("pdf-to-docx", [{ buffer: pdf2, type: "application/pdf", name: "report.pdf" }], {});
  assert.ok(isZip(pdfToDocx.files[0].buffer));
  const docxEntries = await unzipToFiles(pdfToDocx.files[0].buffer);
  const wordXml = docxEntries.files.find((f) => f.name === "word/document.xml");
  assert.ok(wordXml && wordXml.buffer.toString("utf8").includes("FileForge Test Page"));

  const sigB64 = `data:image/png;base64,${pngBuf.toString("base64")}`;
  const signed = await convertPdf("sign-pdf", [{ buffer: pdf2, type: "application/pdf", name: "contract.pdf" }], {
    signaturePng: sigB64,
    page: "2",
    placement: "bottom-right",
  });
  assert.ok(isPdf(signed.files[0].buffer));
});

test("All 9 Data & Archive Converters succeed and emit valid outputs", async () => {
  const xlsxBuf = buildSampleXlsx();
  const csvBuf = Buffer.from("\uFEFFname,city,score\nAlice,Tokyo,99\nBob,London,92\n", "utf8");
  const jsonBuf = Buffer.from(
    JSON.stringify([
      { id: 1, user: { name: "Alice" }, tags: ["pro", "dev"] },
      { id: 2, user: { name: "Bob" }, tags: ["free"] },
    ]),
    "utf8"
  );
  const mdBuf = Buffer.from("# Title\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> Quote\n\n- Item 1\n", "utf8");

  const xlsxToCsv = await convertData("xlsx-to-csv", xlsxBuf, "book.xlsx", {});
  assert.equal(xlsxToCsv.files.length, 2);
  assert.ok(xlsxToCsv.files[0].buffer.toString("utf8").includes("Alice"));

  const jsonToCsv = await convertData("json-to-csv", jsonBuf, "users.json", {});
  assert.ok(jsonToCsv.files[0].buffer.toString("utf8").includes("user.name"));

  const csvToXlsx = await convertData("csv-to-xlsx", csvBuf, "scores.csv", {});
  assert.ok(isZip(csvToXlsx.files[0].buffer));

  const csvToJson = await convertData("csv-to-json", csvBuf, "scores.csv", {});
  const parsedCsvJson = JSON.parse(csvToJson.files[0].buffer.toString("utf8"));
  assert.equal(parsedCsvJson.length, 2);
  assert.equal(parsedCsvJson[0].name, "Alice");

  const jsonToXlsx = await convertData("json-to-xlsx", jsonBuf, "users.json", {});
  assert.ok(isZip(jsonToXlsx.files[0].buffer));

  const xlsxToJson = await convertData("xlsx-to-json", xlsxBuf, "book.xlsx", { sheets: "all" });
  const parsedSheets = JSON.parse(xlsxToJson.files[0].buffer.toString("utf8"));
  assert.ok(Array.isArray(parsedSheets.Team) && Array.isArray(parsedSheets.Stats));

  const formatted = await convertData("json-formatter", jsonBuf, "raw.json", { mode: "minify" });
  assert.ok(!formatted.files[0].buffer.toString("utf8").includes("\n"));

  const html = await convertData("markdown-to-html", mdBuf, "doc.md", {});
  const htmlStr = html.files[0].buffer.toString("utf8");
  assert.ok(htmlStr.includes("<table>") && htmlStr.includes("<blockquote>") && htmlStr.includes("<h1>Title</h1>"));

  const zipBuf = await createZip([
    { name: "folder/hello.txt", buffer: Buffer.from("Hello Zip!") },
    { name: "nested/data.json", buffer: Buffer.from('{"ok":true}') },
  ]);
  const unzipped = await unzipToFiles(zipBuf);
  assert.equal(unzipped.files.length, 2);
  assert.equal(unzipped.files[0].name, "folder/hello.txt");
});

test("All 9 Video & Audio Converters succeed via bundled ffmpeg-static", async () => {
  const ffmpegMod = await import("ffmpeg-static");
  const ffmpegBin = (ffmpegMod.default ?? ffmpegMod) as string;
  const dir = await mkdtemp(path.join(tmpdir(), "ft-test-media-"));
  try {
    const mp4Path = path.join(dir, "sample.mp4");
    const movPath = path.join(dir, "sample.mov");
    const webmPath = path.join(dir, "sample.webm");
    const mkvPath = path.join(dir, "sample.mkv");
    const wavPath = path.join(dir, "sample.wav");
    const m4aPath = path.join(dir, "sample.m4a");
    const gifPath = path.join(dir, "sample.gif");

    // Generate synthetic 0.6s fixtures
    await exec(ffmpegBin, [
      "-y", "-f", "lavfi", "-i", "testsrc=duration=0.6:size=160x120:rate=10",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=0.6",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", mp4Path,
    ]);
    await exec(ffmpegBin, ["-y", "-i", mp4Path, "-c", "copy", movPath]);
    await exec(ffmpegBin, ["-y", "-i", mp4Path, "-c:v", "libvpx", "-c:a", "libvorbis", webmPath]);
    await exec(ffmpegBin, ["-y", "-i", mp4Path, "-c", "copy", mkvPath]);
    await exec(ffmpegBin, ["-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=0.5", wavPath]);
    await exec(ffmpegBin, ["-y", "-i", wavPath, "-c:a", "aac", m4aPath]);
    // Odd-width GIF (121x91) to prove even-dimension scaling fix works!
    await exec(ffmpegBin, [
      "-y", "-f", "lavfi", "-i", "testsrc=duration=0.5:size=121x91:rate=8", gifPath,
    ]);

    const mp4Buf = await readFile(mp4Path);
    const movBuf = await readFile(movPath);
    const webmBuf = await readFile(webmPath);
    const mkvBuf = await readFile(mkvPath);
    const wavBuf = await readFile(wavPath);
    const m4aBuf = await readFile(m4aPath);
    const gifBuf = await readFile(gifPath);

    const mp4ToGif = await convertMedia("mp4-to-gif", mp4Buf, "clip.MP4", { fps: "8", width: "160", colors: "64" });
    assert.ok(isGif(mp4ToGif.files[0].buffer));

    const mp4ToMp3 = await convertMedia("mp4-to-mp3", mp4Buf, "clip.mp4", { quality: "192" });
    assert.ok(isMp3(mp4ToMp3.files[0].buffer));

    const movToMp4 = await convertMedia("mov-to-mp4", movBuf, "clip.mov", {});
    assert.ok(isMp4(movToMp4.files[0].buffer));

    const webmToMp4 = await convertMedia("webm-to-mp4", webmBuf, "clip.webm", {});
    assert.ok(isMp4(webmToMp4.files[0].buffer));

    const mkvToMp4 = await convertMedia("mkv-to-mp4", mkvBuf, "clip.mkv", {});
    assert.ok(isMp4(mkvToMp4.files[0].buffer));

    const wavToMp3 = await convertMedia("wav-to-mp3", wavBuf, "tone.wav", { quality: "320" });
    assert.ok(isMp3(wavToMp3.files[0].buffer));

    const m4aToMp3 = await convertMedia("m4a-to-mp3", m4aBuf, "memo.m4a", { quality: "128" });
    assert.ok(isMp3(m4aToMp3.files[0].buffer));

    const gifToMp4 = await convertMedia("gif-to-mp4", gifBuf, "anim.GIF", {});
    assert.ok(isMp4(gifToMp4.files[0].buffer));

    const compressed = await convertMedia("video-compressor", mp4Buf, "clip.mp4", { crf: "32" });
    assert.ok(isMp4(compressed.files[0].buffer));
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "sharp",
    "heic-convert",
    "unzipper",
    "archiver",
    "mammoth",
    "xlsx",
    "@webtoon/psd",
    "unpdf",
    "ffmpeg-static",
    "exif-reader",
    "@napi-rs/canvas",
    "pdfjs-dist",
  ],
  experimental: {
    proxyTimeout: 300_000,
  },
};

export default nextConfig;

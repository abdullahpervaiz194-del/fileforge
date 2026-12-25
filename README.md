# FileForge — 57 Private Online File Converters

Modern **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS** Bento conversion suite featuring **57 working tools** across Images, PDF & Office Documents, Audio & Video, and Data/ZIP Archives — with **Dark / Light Mode Toggle**, **Continue with Google OAuth 2.0**, live previews, and zero-retention processing.

---

## Highlights

- **Bento Developer UI + Dark & Light Mode Toggle**: Sleek zinc/indigo dark-first design with zero-flash theme persistence (`Sun` / `Moon` toggle in the navbar) and `⌘K` / `Ctrl+K` quick command search.
- **57 Verified Converters**:
  - **23 Image Tools**: HEIC/WebP/AVIF/JFIF/PSD → JPG/PNG, PNG → SVG Vectorizer, SVG → PNG, Image Compressor, Real Multi-Size `.ico` Favicon Generator, 100% Client-Side Photo Watermarker, Passport/ID Cropper (300 DPI), LINE Sticker Maker, Resize/Rotate/Flip, Blur & Mosaic, EXIF Viewer & Scrubber.
  - **16 PDF & Office Tools**: PDF → Word (.DOCX), Word (.DOCX) → PDF, Excel (.XLSX) → PDF, Browser-Local PDF → JPG/PNG (PDF.js Canvas), Merge, Split (custom ranges), Rotate, Interactive E-Sign Pad, Watermark, Page Numbers, Visual Page Organizer, Images/HEIC → PDF.
  - **9 Video & Audio Tools**: Video → GIF (adaptive palette), Video/WAV/M4A → MP3, MOV/WebM/MKV/GIF → MP4, Video Compressor (bundled `ffmpeg-static` — no manual system `ffmpeg` install required).
  - **9 Data & Archive Tools**: Excel/CSV/JSON conversions (with nested object flattening & UTF-8 BOM handling), JSON Beautifier/Minifier, Markdown → Styled HTML (with live preview), Zip-Slip-safe ZIP Explorer with individual file downloads.
- **Continue with Google + Email Auth**: PKCE + CSRF-protected Google OAuth 2.0 + signed HTTP-only JWT (`jose`) sessions + sliding-window rate limits (5× higher limits when signed in).

---

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment Variables (`.env.local` & Deployment)

All API keys and secrets live strictly in environment variables (`.env.local` is gitignored; never commit real secrets):

| Variable | Required | Description |
| --- | --- | --- |
| `AUTH_SECRET` | **Production** | Long random secret for signing JWT cookies (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `GOOGLE_CLIENT_ID` | For Google Sign-In | OAuth 2.0 Client ID from Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | For Google Sign-In | OAuth 2.0 Client Secret from Google Cloud Console |
| `NEXT_PUBLIC_APP_URL` | Optional | Canonical app URL (auto-detected if omitted), e.g. `https://your-app.vercel.app` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional | Bootstrap admin account credentials |

#### Setting up Google OAuth 2.0
1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth 2.0 Client ID** (Web application).
2. Add **Authorized redirect URIs**:
   - Local: `http://localhost:3000/api/auth/google/callback`
   - Production: `https://your-domain.com/api/auth/google/callback`
3. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local` locally and in your hosting dashboard (Vercel, Render, Railway, etc.) for deployment.

---

## Verification Scripts

```bash
npm run type-check   # TypeScript strict check
npm test             # End-to-end automated tests for all 57 converters
npm run build        # Production Next.js build
```

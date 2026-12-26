import sharp from "sharp";
import { mkdir } from "fs/promises";
import path from "path";
import { existsSync } from "fs";

export interface SocialImageVariants {
  landscape: string;   // 1200x630 — Facebook, Telegram, WhatsApp
  square: string;      // 1080x1080 — Instagram
  vertical: string;    // 1080x1920 — TikTok, Stories
  youtube: string;     // 1280x720 — YouTube
}

const LOGO_CANDIDATES = [
  path.join(process.cwd(), "public", "logo_sgn_02-YD0loGopLMFr5JqR.png"),
  path.join(process.cwd(), "public", "logo.svg"),
];

function resolveLogoPath(): string | null {
  for (const candidate of LOGO_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

async function applyWatermark(image: sharp.Sharp, logoPath: string): Promise<sharp.Sharp> {
  const { width, height } = await image.metadata();
  const w = width ?? 1200;
  const h = height ?? 630;
  const left = Math.max(0, w - 140);
  const top = Math.max(0, h - 140);
  return image.composite([{ input: logoPath, top, left }]);
}

/**
 * Generates optimized JPEG variants for social platforms using Sharp's
 * attention-based cropping so faces and key subjects stay centered.
 * Adds a transparent watermark (SGN logo) to the bottom-right corner of each variant.
 */
export async function generateSocialImages(
  postId: string,
  sourcePathOrBuffer: string | Buffer,
  options: { watermark?: boolean } = {}
): Promise<SocialImageVariants> {
  const safeId = postId.replace(/[^a-zA-Z0-9_-]/g, "");
  const outDir = path.join(process.cwd(), "public", "uploads", "social", safeId);
  await mkdir(outDir, { recursive: true });

  const input = sharp(sourcePathOrBuffer);
  const logoPath = resolveLogoPath();
  const applyWm = options.watermark !== false && logoPath;

  const variants: Array<{ name: string; w: number; h: number; file: string }> = [
    { name: "landscape", w: 1200, h: 630, file: "landscape.jpg" },   // Facebook, Telegram, WhatsApp
    { name: "square", w: 1080, h: 1080, file: "square.jpg" },        // Instagram
    { name: "vertical", w: 1080, h: 1920, file: "vertical.jpg" },    // TikTok, Stories
    { name: "youtube", w: 1280, h: 720, file: "youtube.jpg" },       // YouTube
  ];

  await Promise.all(
    variants.map(async (variant) => {
      let chain = input
        .clone()
        .resize(variant.w, variant.h, { fit: "cover", position: "attention" });

      if (applyWm) {
        chain = await applyWatermark(chain, logoPath);
      }

      await chain.jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(outDir, variant.file));
    })
  );

  const base = `/uploads/social/${safeId}`;
  return {
    landscape: `${base}/landscape.jpg`,
    square: `${base}/square.jpg`,
    vertical: `${base}/vertical.jpg`,
    youtube: `${base}/youtube.jpg`,
  };
}

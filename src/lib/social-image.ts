import sharp from "sharp";
import { mkdir } from "fs/promises";
import path from "path";

export interface SocialImageVariants {
  landscape: string; // 1200x630 — Facebook, LinkedIn, X
  square: string;    // 1080x1080 — Instagram
  vertical: string;  // 1080x1920 — TikTok, Shorts, Stories
}

/**
 * Generates 3 optimized JPEG variants for social platforms using Sharp's
 * attention-based cropping so faces and key subjects stay centered.
 */
export async function generateSocialImages(
  postId: string,
  sourcePathOrBuffer: string | Buffer
): Promise<SocialImageVariants> {
  const safeId = postId.replace(/[^a-zA-Z0-9_-]/g, "");
  const outDir = path.join(process.cwd(), "public", "uploads", "social", safeId);
  await mkdir(outDir, { recursive: true });

  const input = sharp(sourcePathOrBuffer);

  await Promise.all([
    input
      .clone()
      .resize(1200, 630, { fit: "cover", position: "attention" })
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(path.join(outDir, "landscape.jpg")),
    input
      .clone()
      .resize(1080, 1080, { fit: "cover", position: "attention" })
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(path.join(outDir, "square.jpg")),
    input
      .clone()
      .resize(1080, 1920, { fit: "cover", position: "attention" })
      .jpeg({ quality: 86, mozjpeg: true })
      .toFile(path.join(outDir, "vertical.jpg")),
  ]);

  const base = `/uploads/social/${safeId}`;
  return {
    landscape: `${base}/landscape.jpg`,
    square: `${base}/square.jpg`,
    vertical: `${base}/vertical.jpg`,
  };
}

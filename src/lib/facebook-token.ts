import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { decryptBuffer, encryptBuffer } from "@/lib/crypto";
import { logger } from "@/lib/logger";

const SETTING_KEY = "facebook_page_token_enc";

export function cleanFacebookToken(raw: string | null | undefined): string {
  return (raw || "")
    .replace(/^(?:FACEBOOK_PAGE_TOKEN=)+/, "")
    .replace(/["']/g, "")
    .trim();
}

/**
 * يحفظ توكن صفحة فيسبوك مشفّراً في قاعدة البيانات (يعمل على Vercel serverless)،
 * مع تحديث ملف `.env` محلياً فقط عند توفر نظام ملفات قابل للكتابة.
 */
export async function saveFacebookPageToken(pageAccessToken: string): Promise<void> {
  const token = cleanFacebookToken(pageAccessToken);
  if (!token) throw new Error("Empty Facebook page token");

  const encrypted = encryptBuffer(Buffer.from(token, "utf8"));
  await prisma.appSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: encrypted },
    create: { key: SETTING_KEY, value: encrypted },
  });

  if (process.env.NODE_ENV !== "production") {
    try {
      const envPath = path.join(process.cwd(), ".env");
      let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf-8") : "";
      if (envContent.includes("FACEBOOK_PAGE_TOKEN=")) {
        envContent = envContent.replace(
          /FACEBOOK_PAGE_TOKEN=.*(\r?\n|$)/,
          `FACEBOOK_PAGE_TOKEN="${token}"$1`
        );
      } else {
        envContent += `\nFACEBOOK_PAGE_TOKEN="${token}"\n`;
      }
      fs.writeFileSync(envPath, envContent);
    } catch (err) {
      logger.warn("FacebookToken", "Could not update local .env (token saved in DB):", err);
    }
  }
}

/**
 * يجلب توكن صفحة فيسبوك من قاعدة البيانات (المشفّر) أولاً ثم من `FACEBOOK_PAGE_TOKEN`.
 */
export async function resolveFacebookPageToken(): Promise<string> {
  try {
    const row = await prisma.appSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true },
    });
    if (row?.value) {
      const decrypted = decryptBuffer(row.value).toString("utf8");
      const cleaned = cleanFacebookToken(decrypted);
      if (cleaned) return cleaned;
    }
  } catch (err) {
    logger.warn("FacebookToken", "Could not read encrypted token from DB, falling back to env:", err);
  }
  return cleanFacebookToken(process.env.FACEBOOK_PAGE_TOKEN);
}

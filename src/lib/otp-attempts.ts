import { prisma } from "@/lib/db";

/**
 * عدّاد المحاولات الخاطئة لـOTP — **مخزَّن في DB** (AppSetting) لا في ذاكرة
 * النسخة، فالإبطال بعد ٣ محاولات يعمل على Serverless متعدّد النسخ.
 * (بلا عمود جديد: نستخدم مخزن الإعدادات الموجود.)
 */

export const MAX_FAILED_ATTEMPTS = 3;

export function otpAttemptsKey(identifier: string): string {
  return `otp-attempts:${identifier}`;
}

export async function readFailedAttempts(key: string): Promise<number> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    const n = Number(row?.value ?? "0");
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0; // لا نُعطّل التحقّق لأن العدّاد لا يُقرأ
  }
}

export async function writeFailedAttempts(key: string, value: number): Promise<void> {
  try {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    });
  } catch {
    /* العدّاد حماية إضافية؛ لا نُسقط الطلب */
  }
}

export async function clearFailedAttempts(key: string): Promise<void> {
  try {
    await prisma.appSetting.delete({ where: { key } });
  } catch {
    /* غير موجود أو فشل غير حرج */
  }
}

/** مفتاح العدّاد من معرّف OTP (نص مُنظَّم). */
export function attemptsKeyFor(identifier: unknown): string {
  return otpAttemptsKey(String(identifier || "").trim());
}

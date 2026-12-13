import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

export function extractRequestIp(req?: Request | null): string | null {
  if (!req) return null;
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 45);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 45) : null;
}

export interface AuditInput {
  userId?: string | null;
  action: string;
  targetTable?: string | null;
  targetId?: string | null;
  details?: string | Record<string, unknown> | null;
  req?: Request | null;
  ipAddress?: string | null;
}

/** يسجّل كل عملية حساسة في جدول AuditLog دون كسر العملية الأصلية عند أي تعثّر عارض. */
export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    const details =
      typeof input.details === "string"
        ? input.details.slice(0, 1000)
        : input.details
        ? JSON.stringify(input.details).slice(0, 1000)
        : null;

    await prisma.auditLog.create({
      data: {
        userId: input.userId || null,
        action: input.action.slice(0, 100),
        targetTable: input.targetTable?.slice(0, 50) || null,
        targetId: input.targetId || null,
        details,
        ipAddress: input.ipAddress ?? extractRequestIp(input.req),
      },
    });
  } catch (err) {
    logger.warn("AuditLog", "Failed to write audit log:", err instanceof Error ? err.message : err);
  }
}

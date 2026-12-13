import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { prisma } from "./db";
import { verifyMobileToken } from "./mobile-token";
import { logger } from "@/lib/logger";

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  roleLevel?: number;
  departmentId?: string | null;
  isSystemOwner?: boolean;
  status?: string;
}

export async function getSessionUser(req?: Request): Promise<SessionUser | null> {
  // 1. Try NextAuth session cookies (primarily for Web client)
  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
      const status = (session.user as any).status ?? "active";
      if (status === "suspended" || status === "pending") return null;
      return {
        id: session.user.id,
        name: session.user.name || null,
        email: session.user.email || null,
        role: (session.user as any).role || "member",
        roleLevel: (session.user as any).roleLevel ?? 3,
        departmentId: (session.user as any).departmentId ?? null,
        isSystemOwner: Boolean((session.user as any).isSystemOwner),
        status,
      };
    }
  } catch (err) {
    logger.error("MobileAuth", "NextAuth session lookup failed:", err);
  }

  // 2. Try Authorization Bearer Token (for Mobile client)
  //    التوكن موقّع بـ HMAC (راجع `@/lib/mobile-token`) — معرّف خام يُرفض.
  if (req) {
    try {
      const authHeader = req.headers.get("authorization");
      if (authHeader?.startsWith("Bearer ")) {
        const raw = authHeader.substring(7).trim();
        const userId = verifyMobileToken(raw);
        if (userId) {
          const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              roleLevel: true,
              departmentId: true,
              isSystemOwner: true,
              status: true,
            },
          });
          if (user && user.status !== "suspended" && user.status !== "pending") {
            return {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role || "member",
              roleLevel: user.roleLevel ?? 3,
              departmentId: user.departmentId ?? null,
              isSystemOwner: Boolean(user.isSystemOwner),
              status: user.status,
            };
          }
        } else if (raw) {
          logger.warn("MobileAuth", "rejected unsigned/legacy bearer token — the user must sign in again");
        }
      }
    } catch (err) {
      logger.error("MobileAuth", "Bearer token lookup failed:", err);
    }
  }

  return null;
}

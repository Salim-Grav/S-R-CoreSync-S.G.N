import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { checkServiceAccess, type ServiceAccessCheckResult } from "@/lib/service-quota";

/**
 * Server-side entry gate for gated smart services.
 * Mirrors the PHP gate flow: checks membership/quota before rendering,
 * redirecting unauthorized or exhausted visitors to `/{locale}/pricing?reason=...`.
 */
export async function enforceServicePageAccess(
  locale: string,
  serviceSlug: string,
  consumeOnEntry = false
): Promise<ServiceAccessCheckResult> {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id ?? null;
  const check = await checkServiceAccess(userId, serviceSlug, consumeOnEntry, locale);

  if (!check.allowed) {
    const safeLocale = locale === "en" || locale === "nl" ? locale : "ar";
    const params = new URLSearchParams({
      reason: check.reason ?? "limit_reached",
      service: serviceSlug,
    });
    redirect(`/${safeLocale}/pricing?${params.toString()}`);
  }

  return check;
}

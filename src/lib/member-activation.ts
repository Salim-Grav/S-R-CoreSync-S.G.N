import { prisma } from "@/lib/db";
import { normalizeDutchProvince } from "@/lib/nl-provinces";
import { invalidateProvinceStatsCache } from "@/lib/province-stats-cache";
import { normalizeOtpIdentifier } from "@/lib/otp-verification";

export function resolveProvinceCode(
  province: string | null | undefined,
  city?: string | null | undefined
): string | null {
  const matched = normalizeDutchProvince(province) ?? normalizeDutchProvince(city);
  return matched?.isoCode ?? null;
}

export function formatMembershipNumber(seq: number): string {
  const safe = Math.max(1, Math.floor(seq));
  return `SGN-${String(safe).padStart(4, "0")}`;
}

export function parseMembershipSequence(code: string | null | undefined): number {
  if (!code) return 0;
  const digits = String(code).replace(/[^0-9]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function assignNextMembershipNumbers(): Promise<{
  memberNumber: number;
  membershipNumber: string;
}> {
  const [lastMember, existingUsers] = await Promise.all([
    prisma.member.findFirst({
      where: { memberNumber: { not: null } },
      orderBy: { memberNumber: "desc" },
      select: { memberNumber: true },
    }),
    prisma.user.findMany({
      where: { membershipNumber: { not: null } },
      select: { membershipNumber: true },
    }),
  ]);

  let maxSeq = lastMember?.memberNumber ?? 0;
  for (const u of existingUsers) {
    const seq = parseMembershipSequence(u.membershipNumber);
    if (seq > maxSeq) maxSeq = seq;
  }

  const nextSeq = maxSeq + 1;
  return {
    memberNumber: nextSeq,
    membershipNumber: formatMembershipNumber(nextSeq),
  };
}

/**
 * Synchronizes a Member record with its User account on approval/rejection/update:
 * - Approval (`accepted` / `active`): sets User `status = "active"`, `provinceCode`,
 *   sequential `membershipNumber`, and refreshes the interactive Netherlands map cache.
 * - Rejection/suspension: suspends linked basic member User and refreshes map cache.
 */
export async function syncMemberApproval(params: {
  memberId: string;
  nextStatus?: string | null;
}) {
  const member = await prisma.member.findUnique({
    where: { id: params.memberId },
    select: {
      id: true,
      memberNumber: true,
      nameAr: true,
      nameNl: true,
      email: true,
      whatsapp: true,
      nlProvincie: true,
      nlCity: true,
      status: true,
      userId: true,
      verifiedIdentifier: true,
      verifiedChannel: true,
    },
  });
  if (!member) return null;

  const status = (params.nextStatus ?? member.status ?? "").toLowerCase();
  const provinceCode = resolveProvinceCode(member.nlProvincie, member.nlCity);

  if (status === "accepted" || status === "active") {
    let memberNumber = member.memberNumber && member.memberNumber > 0 ? member.memberNumber : null;
    let membershipNumber: string | null = memberNumber ? formatMembershipNumber(memberNumber) : null;

    if (!memberNumber || !membershipNumber) {
      const next = await assignNextMembershipNumbers();
      memberNumber = next.memberNumber;
      membershipNumber = next.membershipNumber;
    }

    const normalizedEmail = member.email ? member.email.trim().toLowerCase() : null;
    // البريد "موثّق" فقط إذا كانت قناة التحقق بريدًا ويطابق معرّف OTP هذا البريد نفسه.
    // بغير ذلك لا يجوز ربط حساب مستخدم قائم بمجرد تطابق بريد مُدخل في النموذج.
    const emailVerified = Boolean(
      normalizedEmail &&
      member.verifiedChannel === "email" &&
      normalizeOtpIdentifier(member.verifiedIdentifier) === normalizeOtpIdentifier(normalizedEmail)
    );

    let user = member.userId
      ? await prisma.user.findUnique({
          where: { id: member.userId },
          select: { id: true, membershipNumber: true },
        })
      : null;

    if (!user && normalizedEmail && emailVerified) {
      user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true, membershipNumber: true },
      });
    }

    if (user) {
      let finalMembershipNumber = user.membershipNumber || membershipNumber;
      if (!user.membershipNumber) {
        const collision = await prisma.user.findFirst({
          where: { membershipNumber: finalMembershipNumber, id: { not: user.id } },
          select: { id: true },
        });
        if (collision) {
          const next = await assignNextMembershipNumbers();
          memberNumber = next.memberNumber;
          finalMembershipNumber = next.membershipNumber;
        }
      }

      await prisma.user.update({
        where: { id: user.id },
        data: {
          status: "active",
          provinceCode,
          location: member.nlCity,
          phone: member.whatsapp,
          membershipNumber: finalMembershipNumber,
        },
      });

      await prisma.member.update({
        where: { id: member.id },
        data: {
          memberNumber,
          userId: user.id,
        },
      });
    } else {
      // لا نضع بريدًا غير موثّق على حساب جديد: إن كانت الملكية غير مثبتة لا يُستخدم
      // البريد كمعرّف دخول (يبقى بريد التواصل في سجل Member فقط).
      const createdUser = await prisma.user.create({
        data: {
          name: member.nameAr || member.nameNl,
          email: emailVerified ? normalizedEmail : null,
          phone: member.whatsapp,
          location: member.nlCity,
          provinceCode,
          membershipNumber,
          role: "member",
          status: "active",
        },
      });

      await prisma.member.update({
        where: { id: member.id },
        data: {
          memberNumber,
          userId: createdUser.id,
        },
      });
    }

    invalidateProvinceStatsCache();
    return { memberNumber, membershipNumber, provinceCode, status: "active" };
  }

  if (status === "rejected" || status === "suspended") {
    if (member.userId) {
      const linked = await prisma.user.findUnique({
        where: { id: member.userId },
        select: { id: true, role: true, isSystemOwner: true },
      });
      if (linked && linked.role === "member" && !linked.isSystemOwner) {
        await prisma.user.update({
          where: { id: linked.id },
          data: { status: "suspended" },
        });
      }
    }
    invalidateProvinceStatsCache();
    return { provinceCode, status: "suspended" };
  }

  // Location/province edit without status change
  if (member.userId && provinceCode) {
    await prisma.user.update({
      where: { id: member.userId },
      data: { provinceCode, location: member.nlCity },
    });
  }
  invalidateProvinceStatsCache();
  return { provinceCode, status };
}

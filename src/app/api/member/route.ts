import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendAdminNotificationEmail, sendMemberConfirmationEmail } from "@/lib/email";
import { sendMemberConfirmationWhatsApp, sendAdminNewMemberWhatsApp } from "@/lib/whatsapp";
import { sendTelegramNotification } from "@/lib/telegram";
import { getApiMessage } from "@/lib/api-messages";
import { SITE_URL } from "@/lib/site";
import { createSharedRateLimiter } from "@/lib/rate-limit";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { logger } from "@/lib/logger";
import { resolveProvinceCode } from "@/lib/member-activation";

// حدّ معدّل لطلبات الانتساب: كان المسار بلا أي حدّ سوى تكرار رقم الواتساب
const memberLimiter = createSharedRateLimiter({ maxRequests: 5, windowMs: 60 * 60 * 1000, name: "member-apply" });

function t(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key, vars);
}

export async function POST(req: Request) {
  try {
    const limited = await tooManyShared(memberLimiter, clientKey(req));
    if (limited) return limited;

    const body = await req.json();
    const {
      nameAr, nameNl, birthYear, gender, originCity, whatsapp, email,
      nlProvincie, nlCity, expNl, expOutside, educationLevel, profession,
      skills, maritalStatus, agreed,
    } = body;
    if (!nameAr || !nameNl || !birthYear || !gender || !originCity || !whatsapp || !nlProvincie || !nlCity) {
      return NextResponse.json({ error: t(req, "api.allFieldsRequired") }, { status: 400 });
    }

    const parsedBirthYear = Number.parseInt(String(birthYear), 10);
    if (!Number.isInteger(parsedBirthYear) || parsedBirthYear < 1900 || parsedBirthYear > new Date().getFullYear()) {
      return NextResponse.json({ error: t(req, "api.allFieldsRequired") }, { status: 400 });
    }

    const lastDay = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await prisma.member.findFirst({
      where: { whatsapp, createdAt: { gte: lastDay } },
    });
    if (recent) {
      return NextResponse.json({ error: t(req, "api.duplicateRequest") }, { status: 429 });
    }

    // verify reCAPTCHA if configured (cannot be bypassed by omitting token)
    const token = typeof body.recaptchaToken === "string" ? body.recaptchaToken.trim() : "";
    const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY?.trim();
    if (recaptchaSecret) {
      if (!token) {
        return NextResponse.json({ error: t(req, "api.recaptchaFailed") }, { status: 403 });
      }
      const verify = await fetch("https://www.google.com/recaptcha/api/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: recaptchaSecret, response: token }).toString(),
      });
      const data = await verify.json();
      if (!data.success || data.score < 0.5) {
        return NextResponse.json({ error: t(req, "api.recaptchaFailed") }, { status: 403 });
      }
    }

    const session = await getServerSession(authOptions);
    // منع تعديل بريد العضو بنفسه: إن كان هناك جلسة، يُفرض البريد من حساب الدخول
    const memberEmailForDb = session?.user?.email
      ? session.user.email.trim().toLowerCase()
      : (typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null);

    const provinceCode = resolveProvinceCode(nlProvincie, nlCity);
    let linkedUserId: string | null = session?.user?.id || null;

    if (linkedUserId) {
      if (provinceCode) {
        await prisma.user.update({
          where: { id: linkedUserId },
          data: { provinceCode, location: nlCity, phone: whatsapp },
        }).catch(() => {});
      }
    } else if (memberEmailForDb) {
      const existingUser = await prisma.user.findUnique({
        where: { email: memberEmailForDb },
        select: { id: true, members: { select: { id: true } } },
      });
      if (existingUser && !existingUser.members) {
        linkedUserId = existingUser.id;
      } else if (!existingUser) {
        const createdPendingUser = await prisma.user.create({
          data: {
            name: nameAr || nameNl,
            email: memberEmailForDb,
            phone: whatsapp,
            location: nlCity,
            provinceCode,
            role: "member",
            status: "pending",
            membershipNumber: null,
          },
        });
        linkedUserId = createdPendingUser.id;
      }
    }

    const member = await prisma.member.create({
      data: {
        memberNumber: null,
        nameAr,
        nameNl,
        birthYear: parsedBirthYear,
        gender,
        originCity,
        whatsapp,
        email: memberEmailForDb,
        nlProvincie,
        nlCity,
        expNl: expNl || null,
        expOutside: expOutside || null,
        educationLevel: educationLevel || null,
        profession: profession || null,
        skills: skills || null,
        maritalStatus: maritalStatus || null,
        agreed: agreed !== false,
        status: "pending",
        userId: linkedUserId,
      },
    });

    const admins = await prisma.user.findMany({ where: { role: "admin" }, select: { id: true } });
    await prisma.notification.createMany({
      data: admins.map((a: { id: string }) => ({
        userId: a.id,
        title: t(req, "api.newApplication"),
        message: t(req, "api.newApplicationBy").replace("{name}", nameAr),
        link: "/dashboard/v2/members",
      })),
    });
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
    await sendAdminNotificationEmail(nameAr, nameNl, whatsapp, originCity, locale);
    const memberEmail = memberEmailForDb || session?.user?.email || undefined;
    if (memberEmail) await sendMemberConfirmationEmail(memberEmail, nameAr, locale);
    await sendMemberConfirmationWhatsApp(whatsapp, nameAr, locale);
    await sendAdminNewMemberWhatsApp(nameAr, nameNl, originCity, nlProvincie, locale);
    await sendTelegramNotification(
      t(req, "notification.telegramNewMember", {
        nameAr,
        nameNl,
        whatsapp,
        originCity,
        nlProvincie,
        nlCity,
        url: `${SITE_URL}/dashboard/members`,
      })
    );
    return NextResponse.json({ message: t(req, "api.registrationSuccess"), id: member.id });
  } catch (e: any) {
    logger.error("API/member", "Member registration error:", e?.message || e);
    return NextResponse.json({ error: t(req, "api.registrationError") }, { status: 500 });
  }
}

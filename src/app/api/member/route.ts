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
import { consumeOtpVerification, normalizeOtpIdentifier, resolveOtpVerification } from "@/lib/otp-verification";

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
    const whatsappClean = String(whatsapp).trim();

    const parsedBirthYear = Number.parseInt(String(birthYear), 10);
    if (!Number.isInteger(parsedBirthYear) || parsedBirthYear < 1900 || parsedBirthYear > new Date().getFullYear()) {
      return NextResponse.json({ error: t(req, "api.allFieldsRequired") }, { status: 400 });
    }

    const lastDay = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await prisma.member.findFirst({
      where: { whatsapp: whatsappClean, createdAt: { gte: lastDay } },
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
      // v3 يعيد score رقميًا؛ رموز v2 لا تحمل score (undefined) فلا تُرفض خطأً
      if (!data.success || (typeof data.score === "number" && data.score < 0.5)) {
        return NextResponse.json({ error: t(req, "api.recaptchaFailed") }, { status: 403 });
      }
    }

    const session = await getServerSession(authOptions);
    // منع تعديل بريد العضو بنفسه: إن كان هناك جلسة، يُفرض البريد من حساب الدخول
    const memberEmailForDb = session?.user?.email
      ? session.user.email.trim().toLowerCase()
      : (typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null);

    const provinceCode = resolveProvinceCode(nlProvincie, nlCity);
    // 🔐 الربط بحساب قائم يتم فقط عبر جلسة موثّقة، أو لاحقًا عند الاعتماد إن كان
    // البريد نفسه هو الوسيلة التي أثبت مقدّم الطلب ملكيتها عبر OTP.
    // لا ربط ولا إنشاء مستخدم بمجرد تطابق بريد مكتوب في النموذج.
    const linkedUserId: string | null = session?.user?.id || null;

    // 1) التحقق من توكن إثبات الملكية الصادر عن /api/otp/verify دون استهلاكه بعد
    // إذا كان المستخدم مسجّل دخول عبر جلسة موثّقة (Google/Facebook) ولم يُرسل توكن OTP، يُعفى من التحقق المكرر.
    const hasVerificationToken = typeof body.verificationToken === "string" && body.verificationToken.trim().length > 0;
    const isSessionEmailVerified =
      !hasVerificationToken &&
      Boolean(session?.user?.email && memberEmailForDb && session.user.email.trim().toLowerCase() === memberEmailForDb);
    const pendingVerification = isSessionEmailVerified
      ? null
      : await resolveOtpVerification({
          token: body.verificationToken,
          identifiers: [whatsappClean, memberEmailForDb],
        });
    if (!isSessionEmailVerified && !pendingVerification) {
      return NextResponse.json({ error: t(req, "api.otpVerificationRequired") }, { status: 403 });
    }

    // 2) فحوص تعارض البريد — قبل استهلاك التوكن حتى لا يُحرق على طلب مرفوض
    if (memberEmailForDb) {
      const existingMemberByEmail = await prisma.member.findFirst({
        where: { email: memberEmailForDb },
        select: { id: true },
      });
      if (existingMemberByEmail) {
        return NextResponse.json({ error: t(req, "api.memberEmailAlreadyRegistered") }, { status: 409 });
      }
      if (!linkedUserId) {
        const existingUserByEmail = await prisma.user.findUnique({
          where: { email: memberEmailForDb },
          select: { id: true },
        });
        const emailOwnershipVerified =
          pendingVerification !== null &&
          pendingVerification.channel === "email" &&
          normalizeOtpIdentifier(pendingVerification.identifier) === normalizeOtpIdentifier(memberEmailForDb);
        if (existingUserByEmail && !emailOwnershipVerified) {
          return NextResponse.json({ error: t(req, "api.emailLinkedToAccount") }, { status: 409 });
        }
      }
    }

    // 3) استهلاك ذرّي للتوكن (مرة واحدة فقط، خلال 20 دقيقة) قبل أي كتابة
    let verification: { identifier: string; channel: string };
    if (isSessionEmailVerified && memberEmailForDb) {
      verification = { identifier: memberEmailForDb, channel: "email" };
    } else {
      const consumed = pendingVerification ? await consumeOtpVerification(pendingVerification.id) : false;
      if (!consumed || !pendingVerification) {
        return NextResponse.json({ error: t(req, "api.otpVerificationRequired") }, { status: 403 });
      }
      verification = {
        identifier: pendingVerification.identifier,
        channel: pendingVerification.channel,
      };
    }

    // تحديث حساب الجلسة (إن وُجد) — الهاتف يُحدَّث فقط إذا كانت قناته هي الموثّقة
    if (linkedUserId && provinceCode) {
      const verifiedPhone = verification.channel === "whatsapp" ? whatsappClean : undefined;
      await prisma.user.update({
        where: { id: linkedUserId },
        data: { provinceCode, location: nlCity, ...(verifiedPhone ? { phone: verifiedPhone } : {}) },
      }).catch(() => {});
    }

    const member = await prisma.member.create({
      data: {
        memberNumber: null,
        nameAr,
        nameNl,
        birthYear: parsedBirthYear,
        gender,
        originCity,
        whatsapp: whatsappClean,
        email: memberEmailForDb,
        verifiedIdentifier: verification.identifier,
        verifiedChannel: verification.channel,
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
    // إنشاء مهمة مراجعة تلقائية لمكتب العضوية (مهلة 48 ساعة)
    try {
      await prisma.task.create({
        data: {
          title: `${t(req, "api.newApplication")}: ${nameAr}`,
          description: `${nameNl} — ${nlProvincie} / ${nlCity} — ${whatsappClean}`,
          status: "todo",
          priority: "medium",
          dueDate: new Date(Date.now() + 48 * 60 * 60 * 1000),
          createdBy: linkedUserId || admins[0]?.id || null,
        },
      });
    } catch (taskErr) {
      logger.warn("API/member", `Auto-task creation skipped: ${String(taskErr)}`);
    }
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
    await sendAdminNotificationEmail(nameAr, nameNl, whatsappClean, originCity, locale);
    const memberEmail = memberEmailForDb || session?.user?.email || undefined;
    if (memberEmail) await sendMemberConfirmationEmail(memberEmail, nameAr, locale, member.id);
    await sendMemberConfirmationWhatsApp(whatsappClean, nameAr, locale);
    await sendAdminNewMemberWhatsApp(nameAr, nameNl, originCity, nlProvincie, locale);
    await sendTelegramNotification(
      t(req, "notification.telegramNewMember", {
        nameAr,
        nameNl,
        whatsapp: whatsappClean,
        originCity,
        nlProvincie,
        nlCity,
        url: `${SITE_URL}/dashboard/v2/members`,
      })
    );
    return NextResponse.json({ message: t(req, "api.registrationSuccess"), id: member.id });
  } catch (e: any) {
    if (e?.code === "P2002") {
      // سباق على حقل فريد (بريد/هاتف): الطلب الأول فاز
      return NextResponse.json({ error: t(req, "api.memberEmailAlreadyRegistered") }, { status: 409 });
    }
    logger.error("API/member", "Member registration error:", e?.message || e);
    return NextResponse.json({ error: t(req, "api.registrationError") }, { status: 500 });
  }
}

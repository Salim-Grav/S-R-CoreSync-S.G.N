import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { getApiMessage } from "@/lib/api-messages";

function t(req: Request, key: string, vars?: Record<string, string>) {
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
    return getApiMessage(locale, key, vars);
}

type InvitationType = "membership" | "board" | "membership_activation";

const INVITATION_TEMPLATES: Record<InvitationType, Record<string, { subject: string; body: string }>> = {
    membership: {
        ar: {
            subject: "دعوة للانتساب إلى الجالية السورية في هولندا",
            body: "مرحباً {name},\n\nندعوك للانتساب إلى الجالية السورية في هولندا عبر صفحة التسجيل:\n{link}\n\nننتظر انضمامك إلينا.\n\nمع تحيات,\nإدارة الجالية السورية في هولندا",
        },
        en: {
            subject: "Invitation to join the Syrian Community in the Netherlands",
            body: "Hello {name},\n\nWe invite you to join the Syrian Community in the Netherlands via the registration page:\n{link}\n\nWe look forward to your joining.\n\nBest regards,\nSyrian Community in the Netherlands Management",
        },
        nl: {
            subject: "Uitnodiging om lid te worden van de Syrische Gemeenschap in Nederland",
            body: "Beste {name},\n\nWe nodigen u uit om lid te worden van de Syrische Gemeenschap in Nederland via de registratiepagina:\n{link}\n\nWe kijken uit naar uw deelname.\n\nMet vriendelijke groet,\nBestuur van de Syrische Gemeenschap in Nederland",
        },
    },
    board: {
        ar: {
            subject: "دعوة للترشح لعضوية مجلس الإدارة أو مكتب تنفيذي",
            body: "مرحباً {name},\n\nنود ترشيحك لعضوية مجلس الإدارة أو أحد المكاتب التنفيذية في الجالية السورية في هولندا.\n\nلمزيد من المعلومات ولتقديم طلبك، يرجى زيارة:\n{link}\n\nننتظر ردك.\n\nمع تحيات,\nإدارة الجالية السورية في هولندا",
        },
        en: {
            subject: "Invitation to run for Board of Directors or Executive Office",
            body: "Hello {name},\n\nWe would like to nominate you for the Board of Directors or an Executive Office in the Syrian Community in the Netherlands.\n\nFor more information and to submit your application, please visit:\n{link}\n\nWe look forward to your response.\n\nBest regards,\nSyrian Community in the Netherlands Management",
        },
        nl: {
            subject: "Uitnodiging om te kandidaten voor Bestuur of Directie",
            body: "Beste {name},\n\nWe willen u nomineren voor het Bestuur of een Directie in de Syrische Gemeenschap in Nederland.\n\nVoor meer informatie en het indienen van uw aanvraag, bezoek:\n{link}\n\nWe kijken uit naar uw reactie.\n\nMet vriendelijke groet,\nBestuur van de Syrische Gemeenschap in Nederland",
        },
    },
    membership_activation: {
        ar: {
            subject: "تفعيل عضويتك والترحيب بك في الجالية",
            body: "مرحباً {name},\n\nيسعدنا أن نبلغك بتفعيل عضويتك في الجالية السورية في هولندا.\n\nيمكنك الآن الاستفادة من جميع خدمات ومزايا الجالية.\n\nلزيارة ملفك الشخصي:\n{link}\n\nأهلاً بك بيننا.\n\nمع تحيات,\nإدارة الجالية السورية في هولندا",
        },
        en: {
            subject: "Membership Activation and Welcome",
            body: "Hello {name},\n\nWe are pleased to inform you that your membership in the Syrian Community in the Netherlands has been activated.\n\nYou can now benefit from all community services and benefits.\n\nTo visit your profile:\n{link}\n\nWelcome aboard.\n\nBest regards,\nSyrian Community in the Netherlands Management",
        },
        nl: {
            subject: "Lidmaatschapsactivering en welkom",
            body: "Beste {name},\n\nWe zijn blij u te informeren dat uw lidmaatschap van de Syrische Gemeenschap in Nederland is geactiveerd.\n\nU kunt nu gebruikmaken van alle diensten en voordelen van de gemeenschap.\n\nOm uw profiel te bezoeken:\n{link}\n\nWelkom aan boord.\n\nMet vriendelijke groet,\nBestuur van de Syrische Gemeenschap in Nederland",
        },
    },
};

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
    }

    const body = await req.json();
    const { name, phone, email, telegram, type, locale = "ar", link } = body;

    if (!name || !type) {
        return NextResponse.json({ error: t(req, "api.invalidInput") }, { status: 400 });
    }

    if (!["membership", "board", "membership_activation"].includes(type)) {
        return NextResponse.json({ error: t(req, "api.invalidInvitationType") }, { status: 400 });
    }

    const template = INVITATION_TEMPLATES[type as InvitationType][locale as keyof typeof INVITATION_TEMPLATES[InvitationType]];
    if (!template) {
        return NextResponse.json({ error: t(req, "api.templateNotFound") }, { status: 400 });
    }

    const subject = template.subject.replace("{name}", name);
    const bodyText = template.body.replace("{name}", name).replace("{link}", link || "");

    // سجل الدعوة في AuditLog
    await recordAuditLog({
        userId: session.user.id,
        action: "invitation_sent",
        targetTable: "invitations",
        details: {
            name,
            phone,
            email,
            telegram,
            type,
            locale,
            link,
            subject,
            body: bodyText,
            sentAt: new Date().toISOString(),
        },
        req,
    });

    return NextResponse.json({
        success: true,
        message: t(req, "invitations.sent"),
        data: {
            name,
            phone,
            email,
            telegram,
            type,
            locale,
            subject,
            body: bodyText,
            whatsappUrl: phone ? `https://wa.me/${phone.replace(/\s/g, "")}?text=${encodeURIComponent(bodyText)}` : null,
            telegramUrl: telegram ? `https://t.me/${telegram}` : null,
            mailtoUrl: email ? `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}` : null,
        },
    });
}

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: t(req, "api.unauthorized") }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
    const offset = Number(searchParams.get("offset")) || 0;

    const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
            where: { action: "invitation_sent" },
            include: { user: { select: { id: true, name: true, email: true } } },
            orderBy: { createdAt: "desc" },
            take: limit,
            skip: offset,
        }),
        prisma.auditLog.count({ where: { action: "invitation_sent" } }),
    ]);

    return NextResponse.json({
        invitations: logs.map((log) => ({
            id: log.id,
            createdAt: log.createdAt,
            sentBy: log.user,
            details: log.details ? (typeof log.details === "string" ? JSON.parse(log.details) : log.details) : null,
        })),
        total,
        limit,
        offset,
    });
}

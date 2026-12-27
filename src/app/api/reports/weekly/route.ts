import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { notifyOfficeManagers } from "@/lib/notifications/service";
import { getApiMessage } from "@/lib/api-messages";

/**
 * GET /api/reports/weekly?unitId=...
 * جلب التقارير الأسبوعية لمكتب معين أو جميع التقارير (للمشرفين)
 */
export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ctx = await getUserAuthContext(session.user.id);
    if (!ctx || ctx.status !== "active") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const unitId = searchParams.get("unitId");
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";

    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;

    // غير المشرفين يرون تقارير وحدتهم فقط
    let where: { unitId?: string } = {};
    if (!isTop && unitId) {
        where.unitId = unitId;
    } else if (!isTop && !unitId) {
        // إذا لم يحدد unitId وليس مشرفاً، نعيد فارغ
        return NextResponse.json({ reports: [] });
    } else if (unitId) {
        where.unitId = unitId;
    }

    const reports = await prisma.weeklyReport.findMany({
        where,
        include: {
            unit: { select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true } },
            generatedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
    });

    return NextResponse.json({ reports, locale });
}

/**
 * POST /api/reports/weekly
 * إنشاء تقرير أسبوعي جديد لمكتب معين (يدوي أو عبر Cron)
 * الجسم: { unitId?: string, title?: string, summary?: string, metricsJson?: string, sendNotification?: boolean }
 */
export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ctx = await getUserAuthContext(session.user.id);
    if (!ctx || ctx.status !== "active") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;
    if (!isTop) {
        return NextResponse.json({ error: "Forbidden: only admins can generate weekly reports" }, { status: 403 });
    }

    try {
        const body = await req.json();
        const unitId = typeof body?.unitId === "string" ? body.unitId.trim() : null;
        const title = typeof body?.title === "string" ? body.title.trim() : "";
        const summary = typeof body?.summary === "string" ? body.summary.trim() : "";
        const metricsJson = typeof body?.metricsJson === "string" ? body.metricsJson : "{}";
        const sendNotification = body?.sendNotification !== false; // افتراضياً true

        // إذا لم يُحدد unitId، ننشئ تقريراً عاماً للنظام
        if (unitId) {
            const unit = await prisma.organizationalUnit.findUnique({ where: { id: unitId } });
            if (!unit) {
                return NextResponse.json({ error: "Organizational unit not found" }, { status: 404 });
            }
        }

        // إذا لم يُقدم عنوان، ننشئ عنوان افتراضي
        const reportTitle = title || `التقرير الأسبوعي - ${new Date().toLocaleDateString("ar-SY-u-nu-latn")}`; // i18n-ignore

        const report = await prisma.weeklyReport.create({
            data: {
                unitId: unitId || null,
                title: reportTitle,
                summary: summary || "",
                metricsJson,
                status: "generated",
                generatedById: ctx.id,
            },
            include: {
                unit: { select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true } },
                generatedBy: { select: { id: true, name: true, email: true } },
            },
        });

        await recordAuditLog({
            userId: ctx.id,
            action: "WEEKLY_REPORT_CREATE",
            targetTable: "weekly_reports",
            targetId: report.id,
            details: `Created weekly report "${reportTitle}" for unit ${unitId || "system"}`,
        });

        // إرسال إشعار لمديري المكتب إذا تم الطلب
        if (sendNotification && unitId) {
            const unit = await prisma.organizationalUnit.findUnique({ where: { id: unitId } });
            if (unit) {
                void notifyOfficeManagers({
                    unitId,
                    title: `تقرير أسبوعي جديد: ${reportTitle}`, // i18n-ignore
                    message: summary || `تم إنشاء تقرير أسبوعي جديد لمكتب "${unit.nameAr}".`, // i18n-ignore
                    link: `/dashboard/v2/reports/weekly`,
                    type: "report",
                });
            }
        }

        return NextResponse.json({ ok: true, report }, { status: 201 });
    } catch (err) {
        logger.error("API/reports/weekly", "POST error:", err);
        return NextResponse.json({ error: "Failed to create weekly report" }, { status: 500 });
    }
}

/**
 * PATCH /api/reports/weekly/[id]
 * تحديث حالة التقرير (generated | reviewed | sent)
 */
export async function PATCH(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ctx = await getUserAuthContext(session.user.id);
    if (!ctx || ctx.status !== "active") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;
    if (!isTop) {
        return NextResponse.json({ error: "Forbidden: only admins can update weekly reports" }, { status: 403 });
    }

    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");
        const body = await req.json();
        const status = typeof body?.status === "string" ? body.status : "generated";

        if (!id) {
            return NextResponse.json({ error: "Report ID is required" }, { status: 400 });
        }

        const report = await prisma.weeklyReport.update({
            where: { id },
            data: { status },
            include: {
                unit: { select: { id: true, code: true, nameAr: true } },
            },
        });

        await recordAuditLog({
            userId: ctx.id,
            action: "WEEKLY_REPORT_UPDATE",
            targetTable: "weekly_reports",
            targetId: id,
            details: `Updated weekly report status to "${status}"`,
        });

        return NextResponse.json({ ok: true, report });
    } catch (err) {
        logger.error("API/reports/weekly", "PATCH error:", err);
        return NextResponse.json({ error: "Failed to update weekly report" }, { status: 500 });
    }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { canReadOfficeReports } from "@/lib/org-structure";
import { getUserUnitAccess } from "@/lib/org-structure";
import PDFDocument from "pdfkit";

/**
 * GET /api/reports/office-performance/pdf?unitId=...
 * تقرير أداء المكتب بصيغة PDF (A4) مع pdfkit.
 * محمي بصلاحية canReadOfficeReports أو أن يكون المستخدم رئيس المكتب المعني.
 */
export async function GET(req: NextRequest) {
    const sessionUser = await getSessionUser(req);
    const ctx = await getUserAuthContext(sessionUser?.id);
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const access = await getUserUnitAccess(ctx.id);
    const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 3) <= 1;

    const { searchParams } = new URL(req.url);
    const unitId = searchParams.get("unitId");
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";

    if (!unitId) {
        return NextResponse.json({ error: "unitId is required" }, { status: 400 });
    }

    // التحقق من الصلاحية: مدير عام، أو رئيس المكتب، أو من يملك صلاحية قراءة تقارير المكاتب
    const canRead = isTop || canReadOfficeReports(ctx, access);
    if (!canRead) {
        return NextResponse.json({ error: "Forbidden: cannot read office reports" }, { status: 403 });
    }

    const now = new Date();

    // جلب خطط العمل للوحدة
    const workPlans = await prisma.workPlan.findMany({
        where: { unitId },
        include: {
            tasks: {
                select: { id: true, status: true, dueDate: true },
            },
        },
    });

    // إحصائيات الخطط
    const plansByStatus: Record<string, number> = {};
    let totalPlans = 0;
    let totalTasks = 0;
    let completedTasks = 0;
    let overdueTasks = 0;

    for (const plan of workPlans) {
        totalPlans++;
        const status = plan.status;
        plansByStatus[status] = (plansByStatus[status] || 0) + 1;

        for (const task of plan.tasks) {
            totalTasks++;
            if (task.status === "done") completedTasks++;
            if (task.status !== "done" && task.dueDate && new Date(task.dueDate) < now) overdueTasks++;
        }
    }

    const completionPercent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    // طلبات التطوع للوحدة
    const volunteerRequests = await prisma.volunteerRequest.findMany({
        where: { unitId },
        select: { id: true, status: true, createdAt: true },
    });

    const requestsByStatus: Record<string, number> = {};
    for (const r of volunteerRequests) {
        requestsByStatus[r.status] = (requestsByStatus[r.status] || 0) + 1;
    }

    // المتطوعون النشطون للوحدة
    const activeVolunteers = await prisma.unitAssignment.count({
        where: { unitId, targetType: "volunteer", status: "active" },
    });

    // العقود المولدة
    const contracts = await prisma.volunteerContract.findMany({
        where: { volunteerRequest: { unitId } },
        select: { id: true, status: true, createdAt: true },
    });

    const contractsByStatus: Record<string, number> = {};
    for (const c of contracts) {
        contractsByStatus[c.status] = (contractsByStatus[c.status] || 0) + 1;
    }

    // جلب اسم الوحدة للعرض في التقرير
    const unit = await prisma.organizationalUnit.findUnique({
        where: { id: unitId },
        select: { nameAr: true, nameNl: true, nameEn: true, code: true },
    });

    const unitName = locale === "ar" ? unit?.nameAr : locale === "nl" ? unit?.nameNl : unit?.nameEn || unit?.nameAr || unit?.code || unitId;

    await recordAuditLog({
        userId: ctx.id,
        action: "office_report.pdf_export",
        targetTable: "OrganizationalUnit",
        targetId: unitId,
        details: { unitId, locale, format: "pdf" },
        req,
    });

    // إنشاء PDF باستخدام pdfkit
    const doc = new PDFDocument({
        size: "A4",
        margin: 50,
        info: {
            Title: `تقرير أداء المكتب - ${unitName}`,
            Author: "S&R CoreSync (SGN)",
            Subject: "تقرير أداء المكتب - خطط العمل والمهام والمتطوعين",
            Creator: "S&R CoreSync (SGN)",
        },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // ================= الرأس =================
    doc.fontSize(16).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("S&R CoreSync (SGN)", 50, 40, { align: "center" });

    doc.fontSize(10).font("Helvetica").fillColor("#333333");
    doc.text("التقرير الدوري لأداء المكتب", 50, 58, { align: "center" });
    doc.text(`المكتب: ${unitName}`, 50, 72, { align: "center" });
    doc.text(`التاريخ: ${now.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "nl-NL")}`, 50, 86, { align: "center" });

    // خط فاصل
    doc.lineWidth(0.5).moveTo(50, 100).lineTo(pageWidth - 50, 100).stroke("#1a5632");

    let y = 120;

    // ================= إحصائيات الخطط =================
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("إحصائيات خطط العمل", 50, y);
    y += 20;

    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
    const planStats = [
        { label: "إجمالي الخطط", value: String(totalPlans) },
        { label: "مسودة (DRAFT)", value: String(plansByStatus["DRAFT"] || 0) },
        { label: "في التصويت (BOARD_VOTING)", value: String(plansByStatus["BOARD_VOTING"] || 0) },
        { label: "معتمدة (APPROVED)", value: String(plansByStatus["APPROVED"] || 0) },
        { label: "طلب تعديلات (CHANGES_REQUESTED)", value: String(plansByStatus["CHANGES_REQUESTED"] || 0) },
        { label: "مرفوضة (REJECTED)", value: String(plansByStatus["REJECTED"] || 0) },
    ];

    for (const stat of planStats) {
        doc.text(`${stat.label}: ${stat.value}`, 70, y);
        y += 14;
    }
    y += 10;

    // ================= إحصائيات المهام =================
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("إحصائيات المهام", 50, y);
    y += 20;

    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
    const taskStats = [
        { label: "إجمالي المهام", value: String(totalTasks) },
        { label: "مكتملة", value: String(completedTasks) },
        { label: "متأخرة", value: String(overdueTasks) },
        { label: "نسبة الإنجاز", value: `${completionPercent}%` },
    ];

    for (const stat of taskStats) {
        doc.text(`${stat.label}: ${stat.value}`, 70, y);
        y += 14;
    }
    y += 10;

    // ================= المتطوعون =================
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("المتطوعون وطلبات التطوع", 50, y);
    y += 20;

    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
    const volunteerStats = [
        { label: "المتطوعون النشطون", value: String(activeVolunteers) },
        { label: "إجمالي طلبات التطوع", value: String(volunteerRequests.length) },
    ];

    for (const stat of volunteerStats) {
        doc.text(`${stat.label}: ${stat.value}`, 70, y);
        y += 14;
    }

    // حالات طلبات التطوع
    if (Object.keys(requestsByStatus).length > 0) {
        y += 5;
        doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#1a5632");
        doc.text("حالات طلبات التطوع:", 70, y);
        y += 14;
        doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
        for (const [status, count] of Object.entries(requestsByStatus)) {
            doc.text(`- ${status}: ${count}`, 85, y);
            y += 12;
        }
    }
    y += 10;

    // ================= العقود =================
    doc.fontSize(12).font("Helvetica-Bold").fillColor("#1a5632");
    doc.text("العقود المولدة", 50, y);
    y += 20;

    doc.fontSize(9.5).font("Helvetica").fillColor("#333333");
    doc.text(`إجمالي العقود: ${contracts.length}`, 70, y);
    y += 14;

    if (Object.keys(contractsByStatus).length > 0) {
        for (const [status, count] of Object.entries(contractsByStatus)) {
            doc.text(`- ${status}: ${count}`, 85, y);
            y += 12;
        }
    }
    y += 30;

    // ================= التذييل =================
    const footerY = pageHeight - 60;
    doc.lineWidth(0.5).moveTo(50, footerY).lineTo(pageWidth - 50, footerY).stroke("#1a5632");
    doc.fontSize(7.5).font("Helvetica").fillColor("#999999");
    doc.text(
        `تم إنشاء هذا التقرير بواسطة S&R CoreSync (SGN) — ${now.toISOString()}`,
        50,
        footerY + 10,
        { align: "center", width: pageWidth - 100 }
    );
    doc.text(
        "هذا التقرير سري ومخصص للإدارة فقط.",
        50,
        footerY + 20,
        { align: "center", width: pageWidth - 100 }
    );

    // إنهاء المستند
    doc.end();

    return new Promise<NextResponse>((resolve, reject) => {
        doc.on("end", () => {
            const buffer = Buffer.concat(chunks);
            const fileName = `office-performance-${unitId}-${now.toISOString().slice(0, 10)}.pdf`;
            resolve(
                new NextResponse(buffer, {
                    status: 200,
                    headers: {
                        "Content-Type": "application/pdf",
                        "Content-Disposition": `attachment; filename="${fileName}"`,
                        "Content-Length": String(buffer.length),
                    },
                })
            );
        });
        doc.on("error", reject);
    });
}

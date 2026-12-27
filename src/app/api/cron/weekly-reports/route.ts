import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notifyOfficeManagers } from "@/lib/notifications/service";
import { logger } from "@/lib/logger";
import { recordAuditLog } from "@/lib/audit";

/**
 * POST /api/cron/weekly-reports
 * إنشاء تقارير أسبوعية تلقائية لجميع المكاتب النشطة
 * محمي بـ CRON_SECRET عبر middleware أو فحص يدوي
 */
export async function POST(req: NextRequest) {
    // التحقق من سر الكران
    const cronSecret = req.headers.get("x-cron-secret") || req.headers.get("authorization")?.replace("Bearer ", "");
    if (cronSecret !== process.env.CRON_SECRET) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // جلب جميع الوحدات التنظيمية النشطة
        const units = await prisma.organizationalUnit.findMany({
            where: { isActive: true },
            select: { id: true, code: true, nameAr: true, nameNl: true, nameEn: true },
        });

        const now = new Date();
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - now.getDay()); // بداية الأسبوع (الأحد)
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);

        const results: Array<{ unitId: string; unitCode: string; success: boolean; reportId?: string; error?: string }> = [];

        for (const unit of units) {
            try {
                // جلب إحصائيات المكتب للأسبوع الحالي
                const workPlans = await prisma.workPlan.findMany({
                    where: { unitId: unit.id },
                    include: {
                        tasks: {
                            select: { id: true, status: true, dueDate: true, createdAt: true },
                        },
                    },
                });

                let totalPlans = 0;
                let totalTasks = 0;
                let completedTasks = 0;
                let overdueTasks = 0;
                let plansByStatus: Record<string, number> = {};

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

                const volunteerRequests = await prisma.volunteerRequest.count({
                    where: { unitId: unit.id },
                });

                const activeVolunteers = await prisma.unitAssignment.count({
                    where: { unitId: unit.id, targetType: "volunteer", status: "active" },
                });

                const metricsJson = JSON.stringify({
                    period: { weekStart: weekStart.toISOString(), weekEnd: weekEnd.toISOString() },
                    plans: { total: totalPlans, byStatus: plansByStatus },
                    tasks: { total: totalTasks, completed: completedTasks, overdue: overdueTasks, completionPercent },
                    volunteerRequests: { total: volunteerRequests },
                    volunteers: { active: activeVolunteers },
                });

                const reportTitle = `التقرير الأسبوعي لمكتب "${unit.nameAr}" - الأسبوع ${weekStart.getFullYear()}-W${String(Math.ceil((weekStart.getDate() - weekStart.getDay() + 1) / 7)).padStart(2, '0')}`; // i18n-ignore

                const report = await prisma.weeklyReport.create({
                    data: {
                        unitId: unit.id,
                        title: reportTitle,
                        summary: `تقرير أداء أسبوعي لمكتب "${unit.nameAr}" للفترة من ${weekStart.toLocaleDateString("ar-SY-u-nu-latn")} إلى ${weekEnd.toLocaleDateString("ar-SY-u-nu-latn")}.`, // i18n-ignore
                        metricsJson,
                        status: "generated",
                        generatedById: null, // تم إنشاؤه تلقائياً بواسطة الكران
                    },
                });

                // إرسال إشعار لمديري المكتب
                void notifyOfficeManagers({
                    unitId: unit.id,
                    title: `تقرير أسبوعي جديد: ${reportTitle}`, // i18n-ignore
                    message: `تم إنشاء التقرير الأسبوعي تلقائياً لمكتب "${unit.nameAr}".`, // i18n-ignore
                    link: `/dashboard/v2/reports/weekly`,
                    type: "report",
                });

                await recordAuditLog({
                    userId: null,
                    action: "WEEKLY_REPORT_CRON",
                    targetTable: "weekly_reports",
                    targetId: report.id,
                    details: `Auto-generated weekly report for unit ${unit.code}`,
                });

                results.push({ unitId: unit.id, unitCode: unit.code, success: true, reportId: report.id });
            } catch (err) {
                logger.error("API/cron/weekly-reports", `Failed for unit ${unit.code}:`, err);
                results.push({ unitId: unit.id, unitCode: unit.code, success: false, error: err instanceof Error ? err.message : "Unknown error" });
            }
        }

        const successCount = results.filter((r) => r.success).length;
        const failureCount = results.filter((r) => !r.success).length;

        logger.info("API/cron/weekly-reports", `Generated ${successCount} reports, ${failureCount} failures`);

        return NextResponse.json({
            ok: true,
            generated: successCount,
            failed: failureCount,
            results,
        });
    } catch (err) {
        logger.error("API/cron/weekly-reports", "Fatal error:", err);
        return NextResponse.json({ error: "Failed to generate weekly reports" }, { status: 500 });
    }
}

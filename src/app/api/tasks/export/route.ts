import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getApiMessage } from "@/lib/api-messages";
import { generateXlsx, buildXlsxResponse } from "@/lib/export";
import {
    getUserUnitAccess,
    isAuditReadOnly,
    isOrganizationManager,
} from "@/lib/org-structure";

const TASK_INCLUDE = {
    plan: { select: { id: true, title: true, departmentId: true, unitId: true } },
    assignee: { select: { id: true, name: true, email: true } },
    unit: { select: { id: true, code: true, kind: true, nameAr: true, icon: true } },
} as const;

function tReq(req: Request, key: string, vars?: Record<string, string>) {
    const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
    return getApiMessage(locale, key, vars);
}

export async function GET(req: Request) {
    try {
        const sessionUser = await getSessionUser(req);
        const ctx = await getUserAuthContext(sessionUser?.id);
        if (!ctx) {
            return NextResponse.json({ error: tReq(req, "api.unauthorized") }, { status: 401 });
        }

        const access = await getUserUnitAccess(ctx.id);
        const isTop = ctx.isSystemOwner || (ctx.roleLevel ?? 99) <= 1;

        if (!isTop && isAuditReadOnly(ctx, access)) {
            // لجنة الرقابة الداخلية: اطلاع وتدقيق (قراءة فقط) — مسموح بالتصدير
        } else if (!isTop && !isOrganizationManager(ctx)) {
            return NextResponse.json({ error: tReq(req, "api.forbidden") }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const statusFilter = searchParams.get("status") || "all";
        const search = searchParams.get("search") || "";
        const unitId = searchParams.get("unitId") || "";
        const planId = searchParams.get("planId") || "";

        const where: Record<string, unknown> = {};
        if (statusFilter && statusFilter !== "all") where.status = statusFilter;
        if (unitId) where.unitId = unitId;
        if (planId) where.planId = planId;
        if (search) {
            where.OR = [
                { title: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
            ];
        }

        if (!isTop) {
            const andClauses: Record<string, unknown>[] = [];
            if (access.assignmentIds.length > 0) {
                andClauses.push({ assignmentId: { in: access.assignmentIds } });
            }
            if (access.unitIds.length > 0) {
                andClauses.push({ unitId: { in: access.unitIds } });
                andClauses.push({ plan: { unitId: { in: access.unitIds } } });
            }
            if (ctx.departmentId) {
                andClauses.push({ plan: { departmentId: ctx.departmentId } });
            }
            if (andClauses.length > 0) {
                where.AND = andClauses;
            }
        }

        const tasks = await prisma.task.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 10000,
            include: TASK_INCLUDE,
        });

        const headers = [
            tReq(req, "export.number"),
            tReq(req, "export.title"),
            tReq(req, "export.description"),
            tReq(req, "export.status"),
            tReq(req, "export.priority"),
            tReq(req, "export.assignedTo"),
            tReq(req, "export.unit"),
            tReq(req, "export.plan"),
            tReq(req, "export.startDate"),
            tReq(req, "export.dueDate"),
            tReq(req, "export.recurrence"),
            tReq(req, "export.createdAt"),
        ];

        const rows = tasks.map((task, i) => [
            i + 1,
            task.title,
            task.description ?? "",
            task.status,
            task.priority,
            task.assignee?.name ?? task.assignedTo ?? "",
            task.unit?.nameAr ?? "",
            task.plan?.title ?? "",
            task.startDate ? new Date(task.startDate).toISOString().slice(0, 10) : "",
            task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : "",
            task.recurrence ?? "none",
            new Date(task.createdAt).toISOString().slice(0, 10),
        ]);

        const fileName = `tasks-${Date.now()}`;
        const buffer = generateXlsx({
            fileName,
            headers,
            rows,
            sheetName: tReq(req, "export.sheetName"),
        });

        return buildXlsxResponse(buffer, fileName);
    } catch (e) {
        const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
        return NextResponse.json(
            { error: getApiMessage(locale, "api.serverError") },
            { status: 500 }
        );
    }
}

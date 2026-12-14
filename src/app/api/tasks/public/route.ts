import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/**
 * المهام العامة (صفحة /tasks): المفتوحة فقط، وبحقول عامة لا تكشف المسؤولين أو التفاصيل الداخلية.
 * ملاحظة: حالات المهمة المعتمدة هي todo | in_progress | review | done، لذا نستثني المنجزة
 * بكل صيغها بدل مقارنة "completed" التي لم تكن تطابق شيئًا.
 */
export async function GET() {
  const tasks = await prisma.task.findMany({
    where: { status: { notIn: ["done", "completed", "closed"] } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      priority: true,
      dueDate: true,
      createdAt: true,
    },
  });
  return NextResponse.json(tasks);
}

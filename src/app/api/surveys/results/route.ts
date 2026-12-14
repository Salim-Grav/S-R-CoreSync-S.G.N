import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { endpointLimiters } from "@/lib/endpoint-limits";
import { clientKey, tooManyShared } from "@/lib/request-guard";

export async function GET(req: Request) {
  // S-03: حدّ ٦٠ طلبًا/دقيقة/IP
  const limited = await tooManyShared(endpointLimiters.surveyResults, clientKey(req));
  if (limited) return limited;

  const { searchParams } = new URL(req.url);
  const surveyId = searchParams.get("surveyId");
  if (!surveyId) return NextResponse.json({ error: "surveyId required" }, { status: 400 });

  const survey = await prisma.survey.findUnique({
    where: { id: surveyId },
    include: { options: { orderBy: { votes: "desc" } }, _count: { select: { votes: true } } },
  });

  if (!survey) return NextResponse.json({ error: "Survey not found" }, { status: 404 });

  return NextResponse.json(survey);
}

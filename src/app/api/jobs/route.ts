import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { endpointLimiters, DAY_MS } from "@/lib/endpoint-limits";
import { clientKey, tooManyShared } from "@/lib/request-guard";
import { guardFeatureApi } from "@/lib/feature-flags";

// GET - جلب جميع الوظائف
export async function GET(req: NextRequest) {
  const flagBlock = await guardFeatureApi("jobs");
  if (flagBlock) return flagBlock;

  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category');
    const type = searchParams.get('type');
    const city = searchParams.get('city');
    const province = searchParams.get('province');
    const remote = searchParams.get('remote');
    const featured = searchParams.get('featured');

    const where: any = {
      published: true,
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: new Date() } },
      ],
    };
    if (category) {
      where.category = category;
    }
    if (type) {
      where.type = type;
    }
    if (city) {
      where.city = city;
    }
    if (province) {
      where.province = province;
    }
    if (remote === 'true') {
      where.remote = true;
    }
    if (featured === 'true') {
      where.featured = true;
    }

    const jobs = await prisma.job.findMany({
      where,
      include: {
        author: {
          select: { id: true, name: true, image: true },
        },
        _count: {
          select: { applications: true },
        },
      },
      orderBy: [
        { featured: 'desc' },
        { createdAt: 'desc' },
      ],
      take: 50,
    });

    return NextResponse.json(jobs);
  } catch (error) {
    logger.error("API/jobs", 'Error fetching jobs:', error);
    return NextResponse.json({ error: 'Failed to fetch jobs' }, { status: 500 });
  }
}

/** الحدود القصوى للحقول النصية المسموحة في POST /api/jobs (قائمة حقول صريحة — أي حقل آخر يُتجاهل) */
const JOB_TEXT_LIMITS = {
  title: 160,
  description: 5000,
  company: 120,
  location: 120,
  city: 80,
  province: 80,
  type: 40,
  category: 60,
  salary: 120,
  requirements: 2000,
} as const;

type JobTextField = keyof typeof JOB_TEXT_LIMITS;
const OPTIONAL_JOB_FIELDS: JobTextField[] = ["company", "location", "city", "province", "type", "category", "salary", "requirements"];

const DEFAULT_JOB_TTL_DAYS = 30;
const MAX_JOB_TTL_DAYS = 90;

// POST - إنشاء وظيفة جديدة
// S-05: قائمة حقول مسموحة، featured/published/expiresAt تُضبط خادميًا (للفريق القيادي فقط)،
// حدّ ٣ إعلانات يوميًا لكل مستخدم + ١٠ لكل IP، وأخطاء تحقق 400 نظيفة بدل 500.
export async function POST(req: NextRequest) {
  const flagBlock = await guardFeatureApi("jobs");
  if (flagBlock) return flagBlock;

  try {
    const sessionUser = await getSessionUser(req);
    if (!sessionUser?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const ctx = await getUserAuthContext(sessionUser.id);
    if (!ctx || ctx.status !== "active") {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ipLimited = await tooManyShared(endpointLimiters.jobsCreateIp, clientKey(req));
    if (ipLimited) return ipLimited;
    const dailyLimited = await tooManyShared(endpointLimiters.jobsCreateDaily, ctx.id);
    if (dailyLimited) return dailyLimited;

    const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

    const parsed = await req.json().catch(() => null);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return bad("Invalid JSON body");
    }
    const input = parsed as Record<string, unknown>;

    const readText = (
      field: JobTextField,
      opts: { required?: boolean; min?: number } = {}
    ): { value: string | null; error?: string } => {
      const raw = input[field];
      if (raw === undefined || raw === null || raw === "") {
        return opts.required ? { value: null, error: `${field} is required` } : { value: null };
      }
      if (typeof raw !== "string") return { value: null, error: `${field} must be a string` };
      const trimmed = raw.trim();
      if (!trimmed) return opts.required ? { value: null, error: `${field} is required` } : { value: null };
      if (opts.min !== undefined && trimmed.length < opts.min) {
        return { value: null, error: `${field} is too short` };
      }
      if (trimmed.length > JOB_TEXT_LIMITS[field]) return { value: null, error: `${field} is too long` };
      return { value: trimmed };
    };

    const title = readText("title", { required: true, min: 3 });
    if (title.error) return bad(title.error);
    const description = readText("description", { required: true, min: 10 });
    if (description.error) return bad(description.error);

    const textFields: Record<string, string | null> = {};
    for (const field of OPTIONAL_JOB_FIELDS) {
      const result = readText(field);
      if (result.error) return bad(result.error);
      textFields[field] = result.value;
    }

    let remote = false;
    if (input.remote !== undefined && input.remote !== null) {
      if (typeof input.remote !== "boolean") return bad("remote must be a boolean");
      remote = input.remote;
    }

    // الحقول الحساسة: تُضبط خادميًا؛ الفريق القيادي (المالك/القيادة) فقط يستطيع تمريرها
    const isPrivileged = ctx.isSystemOwner || ctx.roleLevel <= 1;
    let featured = false;
    let published = false;
    let expiresAt = new Date(Date.now() + DEFAULT_JOB_TTL_DAYS * DAY_MS);

    if (isPrivileged) {
      if (input.featured !== undefined && input.featured !== null) {
        if (typeof input.featured !== "boolean") return bad("featured must be a boolean");
        featured = input.featured;
      }
      if (input.published !== undefined && input.published !== null) {
        if (typeof input.published !== "boolean") return bad("published must be a boolean");
        published = input.published;
      }
      if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== "") {
        const date =
          typeof input.expiresAt === "string" || typeof input.expiresAt === "number"
            ? new Date(input.expiresAt)
            : new Date(NaN);
        const now = Date.now();
        if (isNaN(date.getTime()) || date.getTime() <= now || date.getTime() > now + MAX_JOB_TTL_DAYS * DAY_MS) {
          return bad(`expiresAt must be a valid future date within ${MAX_JOB_TTL_DAYS} days`);
        }
        expiresAt = date;
      }
    }

    const job = await prisma.job.create({
      data: {
        title: title.value!,
        description: description.value!,
        company: textFields.company,
        location: textFields.location,
        city: textFields.city,
        province: textFields.province,
        type: textFields.type || 'full-time',
        category: textFields.category || 'general',
        salary: textFields.salary,
        requirements: textFields.requirements,
        remote,
        featured,
        published,
        expiresAt,
        authorId: ctx.id,
      },
    });

    await recordAuditLog({
      userId: ctx.id,
      action: "job.create",
      targetTable: "Job",
      targetId: job.id,
      details: { title: job.title, featured, published, remote },
      req,
    });

    return NextResponse.json(job);
  } catch (error) {
    logger.error("API/jobs", 'Error creating job:', error);
    return NextResponse.json({ error: 'Failed to create job' }, { status: 500 });
  }
}

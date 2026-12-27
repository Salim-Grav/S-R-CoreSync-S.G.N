import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { getApiMessage } from "@/lib/api-messages";
import { triggerSocialShare } from "@/lib/sync/social-share";
import { createSystemNotification } from "@/lib/notifications/service";
import { POST_WORKFLOW_STATUSES, type PostWorkflowStatus, CORE_DEPARTMENTS } from "@/lib/org-rbac";
import { normalizePostNewsCategory, normalizeSourceLabel } from "@/lib/news-origin";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { appendKeyTag } from "@/lib/sync/source-key";
import crypto from "crypto";

function t(req: Request, key: string) {
  const locale = (req as any).cookies?.get?.("NEXT_LOCALE")?.value || "ar";
  return getApiMessage(locale, key);
}

function canSeeContentPanel(ctx: NonNullable<Awaited<ReturnType<typeof getUserAuthContext>>>): boolean {
  return ctx.isSystemOwner || ctx.roleLevel <= 1 || ctx.flags.canWriteContent || ctx.flags.canApprovePublish;
}

export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !canSeeContentPanel(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get("status");
  const deptFilter = searchParams.get("departmentId");

  const where: any = {};
  if (statusFilter && POST_WORKFLOW_STATUSES.includes(statusFilter as any)) {
    where.status = statusFilter;
  }

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  if (isTop) {
    if (deptFilter) where.departmentId = deptFilter;
  } else {
    // مسؤولو وكتّاب المكتب يشاهدون مقالات مكتبهم ومقالاتهم الشخصية
    where.OR = [
      ...(ctx.departmentId ? [{ departmentId: ctx.departmentId }] : []),
      { authorId: ctx.id },
    ];
  }

  const posts = await prisma.post.findMany({
    where,
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    include: {
      department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
      author: { select: { id: true, name: true, email: true } },
      approvedBy: { select: { id: true, name: true } },
    },
  });
  return NextResponse.json(posts);
}

export async function POST(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canWriteContent) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const {
    title, content, excerpt, image, category, tags, source, featured,
    slug, publishTo, membersOnly, suggestionId, departmentId,
    newsCategory, isPinned, sourceLabel,
    titleNl, titleEn, bodyNl, bodyEn, status: requestedStatus,
  } = body;

  const isApprover = ctx.isSystemOwner || ctx.roleLevel <= 1 || ctx.flags.canApprovePublish;
  const canChangeDepartment = ctx.isSystemOwner || ctx.roleLevel <= 1;

  // القسم الافتراضي: "المكتب الإعلامي" (dept_media) — يُمنع تغييره لغير المصرح لهم
  const mediaDept = CORE_DEPARTMENTS.find((d) => d.slug === "media");
  const resolvedDeptId = canChangeDepartment
    ? (typeof departmentId === "string" && departmentId.trim() ? departmentId.trim() : (mediaDept?.id || ctx.departmentId))
    : (mediaDept?.id || ctx.departmentId);

  const isMediaDept = resolvedDeptId === mediaDept?.id;

  // سير العمل الجديد (3 مراحل):
  // 1. أي مكتب غير إعلامي ينشر منشور → "pending_media_review" (قيد مراجعة الإعلام)
  // 2. مدير المكتب الإعلامي يعدل → "pending_president_approval" (بانتظار موافقة الرئيس)
  // 3. رئيس مجلس الإدارة أو مدير المكتب التقني → "published" (اعتماد ونشر) أو "needs_revision" (يحتاج تعديل)
  let finalStatus: PostWorkflowStatus = "draft";
  if (requestedStatus === "pending_media_review") {
    finalStatus = "pending_media_review";
  } else if (requestedStatus === "pending_president_approval") {
    finalStatus = "pending_president_approval";
  } else if (requestedStatus === "needs_revision") {
    finalStatus = "needs_revision";
  } else if (requestedStatus === "published") {
    finalStatus = isApprover ? "published" : (isMediaDept ? "pending_president_approval" : "pending_media_review");
  } else if (isMediaDept && !requestedStatus) {
    finalStatus = isApprover ? "published" : "pending_president_approval";
  } else if (!isMediaDept && !requestedStatus) {
    finalStatus = isApprover ? "published" : "pending_media_review";
  }

  const isPublished = finalStatus === "published";

  const resolvedSlug =
    slug || title.trim().replace(/[^\w\s\u0600-\u06FF-]/g, "").replace(/\s+/g, "-").toLowerCase().slice(0, 80);

  // توليد هوية ثابتة (__key) للمقالات المُنشأة يدوياً حتى لا يفشل تدقيق التكرار
  const manualKey = crypto.createHash("sha256").update(resolvedSlug).digest("hex").slice(0, 24);

  const post = await prisma.post.create({
    data: {
      title,
      content,
      excerpt: excerpt || null,
      image: image || null,
      category: category || t(req, "nav.communityNews"),
      tags: appendKeyTag(tags || null, `__manual:${manualKey}`),
      source: source || t(req, "site.title"),
      featured: isApprover ? Boolean(featured) : false,
      isPinned: isApprover ? Boolean(isPinned) : false,
      newsCategory: normalizePostNewsCategory(newsCategory),
      sourceLabel: normalizeSourceLabel(sourceLabel),
      membersOnly: Boolean(membersOnly),
      published: isPublished,
      status: finalStatus,
      publishedAt: isPublished ? new Date() : null,
      approvedById: isPublished ? ctx.id : null,
      departmentId: resolvedDeptId || null,
      titleNl: titleNl || null,
      titleEn: titleEn || null,
      bodyNl: bodyNl || null,
      bodyEn: bodyEn || null,
      slug: resolvedSlug,
      authorId: ctx.id,
    },
    include: {
      department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
      author: { select: { id: true, name: true, email: true } },
      approvedBy: { select: { id: true, name: true } },
    },
  });

  if (typeof suggestionId === "string" && suggestionId) {
    try {
      const approval = await prisma.aIApproval.findFirst({
        where: { id: suggestionId, kind: "content_draft", status: "pending", requestedBy: ctx.id },
        select: { id: true },
      });
      if (approval) {
        await prisma.aIApproval.update({
          where: { id: approval.id },
          data: { status: "approved", reviewedBy: ctx.id, reviewedAt: new Date(), reviewNote: t(req, "ai.contentDraftAppliedActivity") },
        });
        await prisma.activityLog.create({
          data: {
            memberId: ctx.id,
            userId: ctx.id,
            action: t(req, "ai.contentDraftAppliedActivity"),
            details: post.title.slice(0, 200),
          },
        });
      }
    } catch (error) {
      logger.error("API/pages", "Could not record AI draft approval:", error);
    }
  }

  await recordAuditLog({
    userId: ctx.id,
    action: isPublished ? "post.create_publish" : "post.create_draft",
    targetTable: "Post",
    targetId: post.id,
    details: { title: post.title, status: finalStatus, departmentId: resolvedDeptId },
    req,
  });

  if (isPublished) {
    if (publishTo && Array.isArray(publishTo) && publishTo.length > 0) {
      console.log("[SocialShare] POST /api/pages: استدعاء triggerSocialShare للمنصات:", publishTo, "للمقال:", post.id, post.title);
      triggerSocialShare(post, publishTo);
      console.log("[SocialShare] POST /api/pages: اكتمل استدعاء triggerSocialShare للمقال:", post.id);
    }
    createSystemNotification({
      type: "post",
      title: post.title,
      descriptionOrContent: post.excerpt || post.content || "",
      link: `/news/${post.slug}`,
    }).catch((err) => logger.error("API/pages", "Error sending notification for post:", err));
  }

  return NextResponse.json(post);
}

export async function PATCH(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || (!ctx.flags.canWriteContent && !ctx.flags.canApprovePublish)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const {
    id, title, content, excerpt, image, category, tags, source,
    featured, published, slug, membersOnly, status: requestedStatus,
    departmentId, newsCategory, isPinned, sourceLabel,
    titleNl, titleEn, bodyNl, bodyEn, publishTo,
  } = body;

  const existing = await prisma.post.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isTop = ctx.isSystemOwner || ctx.roleLevel <= 1;
  if (!isTop && existing.departmentId && ctx.departmentId && existing.departmentId !== ctx.departmentId && existing.authorId !== ctx.id) {
    return NextResponse.json({ error: "Forbidden for another department" }, { status: 403 });
  }

  const mediaDept = CORE_DEPARTMENTS.find((d) => d.slug === "media");
  const isMediaDept = existing.departmentId === mediaDept?.id;
  const canChangeDepartment = isTop;

  const wantsPublish = requestedStatus === "published" || published === true;
  const isApprover = isTop || ctx.flags.canApprovePublish;
  if (wantsPublish && !isApprover) {
    return NextResponse.json({ error: "Approval permission (canApprovePublish) required to publish" }, { status: 403 });
  }

  const data: any = {};
  if (title !== undefined) data.title = title;
  if (content !== undefined) data.content = content;
  if (excerpt !== undefined) data.excerpt = excerpt;
  if (image !== undefined) data.image = image;
  if (category !== undefined) data.category = category;
  if (tags !== undefined) data.tags = tags;
  if (source !== undefined) data.source = source;
  if (slug !== undefined) data.slug = slug;
  if (membersOnly !== undefined) data.membersOnly = membersOnly;
  if (titleNl !== undefined) data.titleNl = titleNl || null;
  if (titleEn !== undefined) data.titleEn = titleEn || null;
  if (bodyNl !== undefined) data.bodyNl = bodyNl || null;
  if (bodyEn !== undefined) data.bodyEn = bodyEn || null;
  if (departmentId !== undefined && canChangeDepartment) {
    // المكتب الإعلامي مقفل: لا يُسمح بتغييره لغير المصرح لهم
    if (isMediaDept && !canChangeDepartment) {
      data.departmentId = existing.departmentId;
    } else {
      data.departmentId = departmentId || null;
    }
  }

  if (featured !== undefined && isApprover) {
    data.featured = Boolean(featured);
  }
  if (isPinned !== undefined && isApprover) {
    data.isPinned = Boolean(isPinned);
  }
  if (newsCategory !== undefined) {
    data.newsCategory = normalizePostNewsCategory(newsCategory);
  }
  if (sourceLabel !== undefined) {
    data.sourceLabel = normalizeSourceLabel(sourceLabel);
  }

  if (requestedStatus !== undefined && POST_WORKFLOW_STATUSES.includes(requestedStatus)) {
    data.status = requestedStatus;
    data.published = requestedStatus === "published";
    if (requestedStatus === "published") {
      data.approvedById = ctx.id;
      data.publishedAt = existing.publishedAt || new Date();
    }
  } else if (published !== undefined) {
    data.published = Boolean(published);
    data.status = published ? "published" : "draft";
    if (published) {
      data.approvedById = ctx.id;
      data.publishedAt = existing.publishedAt || new Date();
    }
  }

  const post = await prisma.post.update({
    where: { id },
    data,
    include: {
      department: { select: { id: true, slug: true, nameAr: true, nameNl: true, nameEn: true } },
      author: { select: { id: true, name: true, email: true } },
      approvedBy: { select: { id: true, name: true } },
    },
  });

  const newlyPublished = !existing.published && post.published;
  await recordAuditLog({
    userId: ctx.id,
    action: newlyPublished ? "post.approve_publish" : "post.update",
    targetTable: "Post",
    targetId: post.id,
    details: { title: post.title, status: post.status },
    req,
  });

  if (newlyPublished) {
    if (publishTo && Array.isArray(publishTo) && publishTo.length > 0) {
      console.log("[SocialShare] PATCH /api/pages: استدعاء triggerSocialShare للمنصات:", publishTo, "للمقال:", post.id, post.title);
      triggerSocialShare(post, publishTo);
      console.log("[SocialShare] PATCH /api/pages: اكتمل استدعاء triggerSocialShare للمقال:", post.id);
    }
    createSystemNotification({
      type: "post",
      title: post.title,
      descriptionOrContent: post.excerpt || post.content || "",
      link: `/news/${post.slug}`,
    }).catch((err) => logger.error("API/pages", "Error sending notification for post:", err));
  }

  return NextResponse.json(post);
}

export async function DELETE(req: Request) {
  const sessionUser = await getSessionUser(req);
  const ctx = await getUserAuthContext(sessionUser?.id);
  if (!ctx || !ctx.flags.canApprovePublish) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await req.json();
  const existing = await prisma.post.findUnique({ where: { id }, select: { id: true, title: true, departmentId: true } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(ctx.isSystemOwner || ctx.roleLevel <= 1) && existing.departmentId && existing.departmentId !== ctx.departmentId) {
    return NextResponse.json({ error: "Forbidden for another department" }, { status: 403 });
  }

  await prisma.post.delete({ where: { id } });
  await recordAuditLog({
    userId: ctx.id,
    action: "post.delete",
    targetTable: "Post",
    targetId: id,
    details: { title: existing.title },
    req,
  });
  return NextResponse.json({ success: true });
}

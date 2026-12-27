import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  CORE_DEPARTMENTS,
  canActorManageTarget,
  defaultFlagsForLevel,
  normalizeTaskStatus,
  roleFromLevel,
} from "../org-rbac";

vi.mock("@/lib/mobile-auth", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("@/lib/server-permissions", () => ({
  getUserAuthContext: vi.fn(),
}));
vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(),
}));
vi.mock("@/lib/sync/social-share", () => ({
  triggerSocialShare: vi.fn(),
}));
vi.mock("@/lib/notifications/service", () => ({
  createSystemNotification: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    department: { findMany: vi.fn(), upsert: vi.fn() },
    workPlan: { findMany: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
    post: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    auditLog: { findMany: vi.fn() },
  },
}));

import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { prisma } from "@/lib/db";
import { POST as createPlanPOST } from "@/app/api/work-plans/route";
import { POST as createPostPOST, PATCH as patchPostPATCH } from "@/app/api/pages/route";
import { GET as auditGET } from "@/app/api/audit-logs/route";

describe("organization hierarchy rules", () => {
  it("defines the 7 core organizational departments", () => {
    expect(CORE_DEPARTMENTS.map((d) => d.slug)).toEqual([
      "board",
      "finance",
      "media",
      "org",
      "women_office",
      "tech",
      "events",
    ]);
  });

  it("maps role levels 0..3 to compatible session roles and normalizes task statuses", () => {
    expect(roleFromLevel(0)).toBe("admin");
    expect(roleFromLevel(1)).toBe("admin");
    expect(roleFromLevel(2)).toBe("editor");
    expect(roleFromLevel(3)).toBe("member");
    expect(normalizeTaskStatus("pending")).toBe("todo");
    expect(normalizeTaskStatus("completed")).toBe("done");
    expect(normalizeTaskStatus("review")).toBe("review");
  });

  it("blocks lower levels from modifying system owner or members of other departments", () => {
    const deptHead = {
      id: "u_head",
      roleLevel: 2,
      departmentId: "dept_media",
      isSystemOwner: false,
      canManageDepartmentMembers: true,
    };
    expect(
      canActorManageTarget(deptHead, { id: "u_owner", roleLevel: 0, departmentId: "dept_tech", isSystemOwner: true })
    ).toBe(false);
    expect(
      canActorManageTarget(deptHead, { id: "u_other", roleLevel: 3, departmentId: "dept_events", isSystemOwner: false })
    ).toBe(false);
    expect(
      canActorManageTarget(deptHead, { id: "u_vol", roleLevel: 3, departmentId: "dept_media", isSystemOwner: false }, 3)
    ).toBe(true);
    expect(
      canActorManageTarget(deptHead, { id: "u_vol", roleLevel: 3, departmentId: "dept_media", isSystemOwner: false }, 2)
    ).toBe(false);
    expect(
      canActorManageTarget(deptHead, { id: "u_vol", roleLevel: 3, departmentId: "dept_media", isSystemOwner: false }, 1)
    ).toBe(false);
  });

  it("gives level 2 sensible defaults while withholding approve/publish until granted", () => {
    const flags = defaultFlagsForLevel(2);
    expect(flags.canCreateWorkPlans).toBe(true);
    expect(flags.canAssignTasks).toBe(true);
    expect(flags.canApprovePublish).toBe(false);
  });
});

describe("workflow & RBAC API enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forbids cross-department work plan creation by a level 2 head", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u_head", name: "Head", email: "h@x.nl", role: "editor" });
    vi.mocked(getUserAuthContext).mockResolvedValue({
      id: "u_head",
      name: "Head",
      email: "h@x.nl",
      role: "editor",
      roleLevel: 2,
      departmentId: "dept_media",
      subRoleTitle: "مدير مكتب",
      status: "active",
      isSystemOwner: false,
      flags: defaultFlagsForLevel(2),
    });

    const res = await createPlanPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        body: JSON.stringify({ title: "خطة الفعاليات", departmentId: "dept_events" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(403);
  });

  it("forces writer posts into pending_review/draft and blocks self-publishing without canApprovePublish", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u_writer", name: "Writer", email: "w@x.nl", role: "member" });
    vi.mocked(getUserAuthContext).mockResolvedValue({
      id: "u_writer",
      name: "Writer",
      email: "w@x.nl",
      role: "member",
      roleLevel: 3,
      departmentId: "dept_media",
      subRoleTitle: "محرر",
      status: "active",
      isSystemOwner: false,
      flags: {
        canManageDepartmentMembers: false,
        canCreateWorkPlans: false,
        canAssignTasks: false,
        canWriteContent: true,
        canApprovePublish: false,
        canViewReports: false,
        canManageMembershipCards: false,
      },
    });
    vi.mocked((prisma as any).post.create).mockResolvedValue({
      id: "p1",
      title: "News",
      slug: "news",
      status: "pending_review",
      published: false,
    });

    const createRes = await createPostPOST(
      new Request("http://localhost/api/pages", {
        method: "POST",
        body: JSON.stringify({ title: "News", content: "Body", status: "published" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(createRes.status).toBe(200);
    expect(vi.mocked((prisma as any).post.create).mock.calls[0][0].data.published).toBe(false);
    expect(vi.mocked((prisma as any).post.create).mock.calls[0][0].data.status).toBe("pending_president_approval");

    vi.mocked((prisma as any).post.findUnique).mockResolvedValue({
      id: "p1",
      departmentId: "dept_media",
      authorId: "u_writer",
      published: false,
    });
    const publishRes = await patchPostPATCH(
      new Request("http://localhost/api/pages", {
        method: "PATCH",
        body: JSON.stringify({ id: "p1", status: "published" }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(publishRes.status).toBe(403);
  });

  it("blocks /api/audit-logs without canViewReports", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u3", name: "Member", email: "m@x.nl", role: "member" });
    vi.mocked(getUserAuthContext).mockResolvedValue({
      id: "u3",
      name: "Member",
      email: "m@x.nl",
      role: "member",
      roleLevel: 3,
      departmentId: "dept_media",
      subRoleTitle: "عضو منتسب",
      status: "active",
      isSystemOwner: false,
      flags: defaultFlagsForLevel(3),
    });

    const res = await auditGET(new NextRequest("http://localhost/api/audit-logs"));
    expect(res.status).toBe(403);
  });
});

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/mobile-auth", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("@/lib/server-permissions", () => ({
  getUserAuthContext: vi.fn(),
}));
vi.mock("@/lib/auth-helpers", () => ({
  requireAuthorize: vi.fn(),
}));
vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    organizationalUnit: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
    unitAssignment: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    workPlan: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    task: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    member: { findUnique: vi.fn(), findMany: vi.fn() },
    volunteer: { findUnique: vi.fn(), findMany: vi.fn() },
    notification: { create: vi.fn() },
    auditLog: { findMany: vi.fn(), create: vi.fn() },
  },
}));

import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { requireAuthorize } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db";
import { getApiMessage } from "@/lib/api-messages";
import {
  DAY_MS,
  DUE_SOON_WINDOW_MS,
  addTaskToLoad,
  emptyLoadCounts,
  isTaskPriority,
  isTaskRecurrence,
  nextOccurrence,
  normalizePriority,
  normalizeRecurrence,
  parseDateInput,
  pickLeastLoaded,
  sortTasksForBoard,
  taskScheduleState,
  validateTaskSchedule,
} from "../work-scheduling";
import { EMPTY_UNIT_PERMISSION_FLAGS } from "../org-structure";
import { POST as tasksPOST, PATCH as tasksPATCH } from "@/app/api/tasks/route";
import { GET as tasksPublicGET } from "@/app/api/tasks/public/route";
import { POST as plansPOST } from "@/app/api/work-plans/route";
import { GET as workloadGET } from "@/app/api/tasks/workload/route";
import { POST as cronTasksPOST, GET as cronTasksGET } from "@/app/api/cron/tasks/route";

const prismaMock = prisma as any;

function accessRow(unitId: string, code: string, position: string, kind = "executive", permissions: Record<string, boolean> = {}) {
  return {
    id: `as_${unitId}_${position}`,
    unitId,
    position,
    title: null,
    permissions: JSON.stringify(permissions),
    status: "active",
    unit: { id: unitId, code, kind, nameAr: code, isActive: true },
  };
}

let accessRows: any[] = [];
function setAccess(rows: any[]) {
  accessRows = rows;
}

function ctx(overrides: Record<string, unknown> = {}) {
  return {
    id: "u1",
    name: "Test User",
    email: "u1@test.nl",
    role: "member",
    roleLevel: 3,
    departmentId: null as string | null,
    subRoleTitle: "عضو منتسب",
    status: "active",
    isSystemOwner: false,
    flags: { ...EMPTY_UNIT_PERMISSION_FLAGS },
    ...overrides,
  };
}

const managerCtx = () =>
  ctx({
    id: "u_admin",
    role: "admin",
    roleLevel: 1,
    flags: {
      canManageDepartmentMembers: true,
      canCreateWorkPlans: true,
      canAssignTasks: true,
      canWriteContent: true,
      canApprovePublish: true,
      canViewReports: true,
      canManageMembershipCards: true,
    },
  });

const mediaUnit = {
  id: "unit_media",
  code: "media",
  kind: "executive",
  nameAr: "المكتب الإعلامي",
  nameNl: "Mediabureau",
  nameEn: "Media Office",
  descriptionAr: "x",
  subCommittees: "[]",
  icon: "Megaphone",
  displayOrder: 7,
  departmentId: "dept_media",
  isActive: true,
  createdAt: new Date("2026-01-01"),
};

const eventsUnit = {
  ...mediaUnit,
  id: "unit_events",
  code: "events",
  kind: "executive",
  nameAr: "مكتب الأنشطة",
  nameNl: "Bureau Activiteiten",
  nameEn: "Activities Office",
  displayOrder: 10,
  departmentId: "dept_events",
};

beforeEach(() => {
  vi.clearAllMocks();
  for (const group of Object.values(prismaMock)) {
    for (const fn of Object.values(group as Record<string, unknown>)) {
      (fn as { mockReset?: () => void }).mockReset?.();
    }
  }
  setAccess([]);
  vi.mocked(requireAuthorize).mockResolvedValue(false);
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u1", name: "Test", email: "u1@test.nl", role: "member" } as any);
  vi.mocked(getUserAuthContext).mockResolvedValue(ctx() as any);

  // استعلام صلاحيات الوحدات (include.unit.select.isActive) يعيد accessRows
  prismaMock.unitAssignment.findMany.mockImplementation(async (args: any) => {
    if (args?.include?.unit?.select?.isActive) return accessRows;
    return [];
  });
  prismaMock.organizationalUnit.findMany.mockResolvedValue([]);
  prismaMock.organizationalUnit.findUnique.mockResolvedValue(null);
  prismaMock.workPlan.findMany.mockResolvedValue([]);
  prismaMock.task.findMany.mockResolvedValue([]);
  prismaMock.member.findMany.mockResolvedValue([]);
  prismaMock.volunteer.findMany.mockResolvedValue([]);
  prismaMock.user.findMany.mockResolvedValue([]);
  prismaMock.notification.create.mockResolvedValue({});
  prismaMock.task.create.mockImplementation(async (args: any) => ({ id: "t_created", ...args.data }));
  prismaMock.task.update.mockImplementation(async (args: any) => ({ id: args.where.id, ...args.data }));
  prismaMock.workPlan.create.mockImplementation(async (args: any) => ({ id: "p_created", ...args.data }));
});

// ═══════════════════ 1) دوال الجدولة النقية ═══════════════════

describe("work-scheduling pure helpers", () => {
  const now = new Date("2026-12-14T10:00:00.000Z");

  it("normalizes priorities, recurrences, and date inputs", () => {
    expect(isTaskPriority("high")).toBe(true);
    expect(isTaskPriority("urgent")).toBe(false);
    expect(normalizePriority("urgent")).toBe("high");
    expect(normalizePriority("unknown")).toBe("medium");
    expect(normalizePriority(null)).toBe("medium");

    expect(isTaskRecurrence("weekly")).toBe(true);
    expect(isTaskRecurrence("yearly")).toBe(false);
    expect(normalizeRecurrence("monthly")).toBe("monthly");
    expect(normalizeRecurrence("bogus")).toBe("none");

    expect(parseDateInput("")).toEqual({ valid: true, date: null });
    expect(parseDateInput(undefined)).toEqual({ valid: true, date: null });
    expect(parseDateInput("not-a-date")).toEqual({ valid: false, date: null });
    const parsed = parseDateInput("2026-12-20");
    expect(parsed.valid).toBe(true);
    expect(parsed.date?.toISOString().slice(0, 10)).toBe("2026-12-20");
  });

  it("classifies task schedule state (done / overdue / due soon / scheduled / upcoming / unscheduled)", () => {
    expect(taskScheduleState({ status: "done", dueDate: new Date(now.getTime() - DAY_MS) }, now)).toBe("done");
    expect(taskScheduleState({ status: "todo", dueDate: new Date(now.getTime() - 1000) }, now)).toBe("overdue");
    expect(taskScheduleState({ status: "in_progress", dueDate: new Date(now.getTime() + 3600_000) }, now)).toBe("due_soon");
    expect(taskScheduleState({ status: "todo", dueDate: new Date(now.getTime() + DUE_SOON_WINDOW_MS) }, now)).toBe("due_soon");
    expect(taskScheduleState({ status: "review", dueDate: new Date(now.getTime() + DUE_SOON_WINDOW_MS + 1000) }, now)).toBe("scheduled");
    expect(taskScheduleState({ status: "todo", startDate: new Date(now.getTime() + DAY_MS) }, now)).toBe("upcoming");
    expect(taskScheduleState({ status: "todo" }, now)).toBe("unscheduled");
  });

  it("sorts the board: overdue first, then nearest due date, then priority; done at the end", () => {
    const tasks = [
      { id: "done-old", status: "done", priority: "high", dueDate: null, createdAt: "2026-01-01T00:00:00Z" },
      { id: "no-date-low", status: "todo", priority: "low", dueDate: null, createdAt: "2026-01-05T00:00:00Z" },
      { id: "no-date-high", status: "todo", priority: "high", dueDate: null, createdAt: "2026-01-06T00:00:00Z" },
      { id: "later", status: "todo", priority: "high", dueDate: "2026-12-30T10:00:00Z", createdAt: "2026-01-02T00:00:00Z" },
      { id: "overdue", status: "in_progress", priority: "low", dueDate: "2026-12-10T10:00:00Z", createdAt: "2026-01-03T00:00:00Z" },
      { id: "soon", status: "todo", priority: "medium", dueDate: "2026-12-15T10:00:00Z", createdAt: "2026-01-04T00:00:00Z" },
    ];
    expect(sortTasksForBoard(tasks).map((t) => t.id)).toEqual([
      "overdue",
      "soon",
      "later",
      "no-date-high",
      "no-date-low",
      "done-old",
    ]);
  });

  it("validates task schedule consistency", () => {
    expect(validateTaskSchedule({ startDate: new Date("2026-12-15"), dueDate: new Date("2026-12-20") })).toBeNull();
    expect(validateTaskSchedule({ startDate: new Date("2026-12-21"), dueDate: new Date("2026-12-20") })).toBe("due_before_start");
    expect(validateTaskSchedule({ recurrence: "weekly" })).toBe("recurrence_needs_date");
    expect(
      validateTaskSchedule({ dueDate: new Date("2026-12-20"), recurrence: "weekly", recurrenceUntil: new Date("2026-12-19") })
    ).toBe("recurrence_until_before_due");
    expect(validateTaskSchedule({ recurrenceUntil: new Date("2026-12-19") })).toBe("recurrence_until_without_date");
    expect(
      validateTaskSchedule({
        dueDate: new Date("2026-12-20"),
        recurrence: "weekly",
        recurrenceUntil: new Date("2027-01-31"),
      })
    ).toBeNull();
  });

  it("computes the next recurring occurrence in the future and respects recurrenceUntil", () => {
    const due = new Date("2026-12-20T10:00:00.000Z");

    // أُنجزت قبل موعدها ⇒ النسخة التالية بعد أسبوع من نفس الموعد
    const weekly = nextOccurrence(new Date("2026-12-18T00:00:00.000Z"), { dueDate: due, recurrence: "weekly" });
    expect(weekly?.dueDate?.toISOString()).toBe("2026-12-27T10:00:00.000Z");
    expect(weekly?.startDate).toBeNull();

    // تجاوزنا موعدًا سابقًا ⇒ يتقدّم بأضاعف الفاصل حتى يصبح في المستقبل
    const late = nextOccurrence(new Date("2026-12-30T10:00:00.000Z"), { dueDate: due, recurrence: "weekly" });
    expect(late?.dueDate?.toISOString()).toBe("2027-01-03T10:00:00.000Z");

    // date-start يُزاح مع date-due بنفس المقدار
    const withStart = nextOccurrence(new Date("2026-12-18T00:00:00.000Z"), {
      startDate: new Date("2026-12-18T10:00:00.000Z"),
      dueDate: due,
      recurrence: "weekly",
    });
    expect(withStart?.startDate?.toISOString()).toBe("2026-12-25T10:00:00.000Z");
    expect(withStart?.dueDate?.toISOString()).toBe("2026-12-27T10:00:00.000Z");

    expect(nextOccurrence(new Date("2026-12-18T00:00:00.000Z"), { dueDate: due, recurrence: "none" })).toBeNull();
    expect(
      nextOccurrence(new Date("2026-12-18T00:00:00.000Z"), {
        dueDate: due,
        recurrence: "weekly",
        recurrenceUntil: new Date("2026-12-26T00:00:00.000Z"),
      })
    ).toBeNull();
    expect(
      nextOccurrence(new Date("2026-12-18T00:00:00.000Z"), {
        dueDate: due,
        recurrence: "daily",
        recurrenceUntil: new Date("2026-12-22T00:00:00.000Z"),
      })?.dueDate?.toISOString()
    ).toBe("2026-12-21T10:00:00.000Z");
  });

  it("aggregates workload counts and recommends the least loaded member (with overdue weighting)", () => {
    const load = emptyLoadCounts();
    addTaskToLoad(load, { status: "todo", dueDate: new Date(now.getTime() - DAY_MS), updatedAt: now }, now);
    addTaskToLoad(load, { status: "in_progress", dueDate: null, updatedAt: now }, now);
    addTaskToLoad(load, { status: "review", dueDate: new Date(now.getTime() + DAY_MS), updatedAt: now }, now);
    addTaskToLoad(load, { status: "done", updatedAt: new Date(now.getTime() - 5 * DAY_MS) }, now);
    addTaskToLoad(load, { status: "done", updatedAt: new Date(now.getTime() - 60 * DAY_MS) }, now);
    expect(load).toEqual({ open: 3, inProgress: 1, review: 1, overdue: 1, doneLast30: 1 });

    const people = [
      { assignmentId: "as_busy", load: { open: 2, inProgress: 0, review: 0, overdue: 1, doneLast30: 0 } },
      { assignmentId: "as_light", load: { open: 1, inProgress: 0, review: 0, overdue: 0, doneLast30: 0 } },
    ];
    expect(pickLeastLoaded(people)?.assignmentId).toBe("as_light");
    // عند تساوي الدرجة: الأكثر إنجازًا خلال ٣٠ يومًا
    expect(
      pickLeastLoaded([
        { assignmentId: "as_x", load: { open: 1, inProgress: 0, review: 0, overdue: 0, doneLast30: 0 } },
        { assignmentId: "as_y", load: { open: 1, inProgress: 0, review: 0, overdue: 0, doneLast30: 4 } },
      ])?.assignmentId
    ).toBe("as_y");
    expect(pickLeastLoaded([])).toBeNull();
  });
});

// ═══════════════════ 2) واجهة المهام: الجدولة والإسناد ═══════════════════

describe("POST /api/tasks — scheduling and assignment validation", () => {
  it("creates a task with start date, due date, recurrence, and priority", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);

    const res = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "تقرير أسبوعي",
          unitId: "unit_media",
          startDate: "2026-12-15",
          dueDate: "2026-12-20",
          recurrence: "weekly",
          recurrenceUntil: "2027-01-31",
          priority: "high",
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = prismaMock.task.create.mock.calls[0][0].data;
    expect(data.startDate).toBeInstanceOf(Date);
    expect(data.dueDate).toBeInstanceOf(Date);
    expect(data.recurrenceUntil).toBeInstanceOf(Date);
    expect(data).toMatchObject({ recurrence: "weekly", priority: "high", reminderLevel: 0, status: "todo" });
  });

  it("rejects a due date before the start date", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const res = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "مهمة", startDate: "2026-12-21", dueDate: "2026-12-20" }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("due_before_start");
    expect(prismaMock.task.create).not.toHaveBeenCalled();
  });

  it("rejects invalid recurrence, invalid priority, and invalid dates", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const invalidBodies = [
      { title: "مهمة", recurrence: "yearly" },
      { title: "مهمة", priority: "urgent" },
      { title: "مهمة", dueDate: "not-a-date" },
      { title: "مهمة", recurrence: "weekly" },
    ];
    for (const body of invalidBodies) {
      const res = await tasksPOST(
        new Request("http://localhost/api/tasks", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      );
      expect(res.status).toBe(400);
    }
    expect(prismaMock.task.create).not.toHaveBeenCalled();
  });

  it("rejects an assignment that belongs to a different unit", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.unitAssignment.findUnique.mockResolvedValue({
      id: "as7",
      unitId: "unit_media",
      status: "active",
      userId: null,
    });
    const res = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "مهمة", unitId: "unit_finance", assignmentId: "as7" }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("does not belong");
    expect(prismaMock.task.create).not.toHaveBeenCalled();
  });

  it("rejects assigning to a non-existent or suspended account", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    const missing = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "مهمة", assignedTo: "u_ghost" }),
      })
    );
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toBe("Assignee not found");

    prismaMock.user.findUnique.mockResolvedValueOnce({ id: "u_susp", status: "suspended" });
    const suspended = await tasksPOST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "مهمة", assignedTo: "u_susp" }),
      })
    );
    expect(suspended.status).toBe(400);
    expect((await suspended.json()).error).toBe("Assignee is suspended");
    expect(prismaMock.task.create).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/tasks — completion and recurring next occurrence", () => {
  it("marks completedAt and spawns the next occurrence when a recurring task is completed", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const due = new Date(Date.now() + 3 * DAY_MS);
    const existing = {
      id: "t_rec",
      title: "تقرير أسبوعي",
      description: "وصف",
      priority: "high",
      status: "in_progress",
      assignedTo: "u_member",
      assignmentId: null,
      unitId: "unit_media",
      planId: null,
      createdBy: "u_admin",
      startDate: null,
      dueDate: due,
      recurrence: "weekly",
      recurrenceUntil: null,
      reminderLevel: 1,
      plan: null,
    };
    prismaMock.task.findUnique.mockResolvedValue(existing);
    prismaMock.task.update.mockImplementation(async (args: any) => ({ ...existing, ...args.data }));
    prismaMock.task.create.mockImplementation(async (args: any) => ({ id: "t_next", ...args.data }));

    const res = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "t_rec", status: "done" }),
      })
    );
    expect(res.status).toBe(200);
    const updatedData = prismaMock.task.update.mock.calls[0][0].data;
    expect(updatedData.status).toBe("done");
    expect(updatedData.completedAt).toBeInstanceOf(Date);

    expect(prismaMock.task.create).toHaveBeenCalledTimes(1);
    const nextData = prismaMock.task.create.mock.calls[0][0].data;
    expect(nextData).toMatchObject({
      title: "تقرير أسبوعي",
      status: "todo",
      priority: "high",
      assignedTo: "u_member",
      unitId: "unit_media",
      recurrence: "weekly",
      reminderLevel: 0,
    });
    expect(new Date(nextData.dueDate).getTime()).toBe(due.getTime() + 7 * DAY_MS);
    const body = await res.json();
    expect(body.nextOccurrence?.id).toBe("t_next");
    expect(prismaMock.notification.create).toHaveBeenCalled();
  });

  it("does not spawn a next occurrence past recurrenceUntil", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const due = new Date(Date.now() + 3 * DAY_MS);
    const existing = {
      id: "t_rec_end",
      title: "تقرير",
      priority: "medium",
      status: "in_progress",
      assignedTo: "u_member",
      assignmentId: null,
      unitId: "unit_media",
      planId: null,
      createdBy: "u_admin",
      startDate: null,
      dueDate: due,
      recurrence: "weekly",
      recurrenceUntil: new Date(due.getTime() + 2 * DAY_MS),
      plan: null,
    };
    prismaMock.task.findUnique.mockResolvedValue(existing);
    prismaMock.task.update.mockImplementation(async (args: any) => ({ ...existing, ...args.data }));

    const res = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "t_rec_end", status: "done" }),
      })
    );
    expect(res.status).toBe(200);
    expect(prismaMock.task.create).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.nextOccurrence).toBeUndefined();
  });

  it("clears completedAt when a done task is reopened", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.task.findUnique.mockResolvedValue({
      id: "t_reopen",
      title: "مهمة",
      status: "done",
      completedAt: new Date(),
      assignedTo: null,
      assignmentId: null,
      unitId: null,
      plan: null,
      recurrence: "none",
    });
    prismaMock.task.update.mockImplementation(async (args: any) => ({ id: "t_reopen", ...args.data }));

    const res = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "t_reopen", status: "in_progress" }),
      })
    );
    expect(res.status).toBe(200);
    const data = prismaMock.task.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: "in_progress", completedAt: null });
  });

  it("rejects an invalid merged schedule (due before existing start date)", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    prismaMock.task.findUnique.mockResolvedValue({
      id: "t_bad",
      title: "مهمة",
      status: "todo",
      startDate: new Date("2026-12-20"),
      dueDate: null,
      recurrence: "none",
      assignedTo: null,
      assignmentId: null,
      unitId: null,
      plan: null,
    });
    const res = await tasksPATCH(
      new Request("http://localhost/api/tasks", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "t_bad", dueDate: "2026-12-01" }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("due_before_start");
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });
});

// ═══════════════════ 3) خطط العمل: صلاحية الإسناد على مستوى الوحدة ═══════════════════

describe("POST /api/work-plans — unit-scoped task assignment", () => {
  it("lets a unit head create a work plan with a routed task using the unit-level canAssignTasks permission", async () => {
    setAccess([accessRow("unit_media", "media", "رئيس مكتب")]);
    prismaMock.organizationalUnit.findUnique.mockResolvedValue(mediaUnit);
    prismaMock.workPlan.create.mockImplementation(async (args: any) => ({ id: "p_unit", ...args.data }));
    prismaMock.task.create.mockImplementation(async (args: any) => ({ id: "t_unit", ...args.data }));

    const res = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "خطة الإعلام",
          unitId: "unit_media",
          taskTitle: "تحرير الخبر",
          taskRecurrence: "weekly",
          dueDate: "2026-12-30",
          taskPriority: "high",
        }),
      })
    );
    expect(res.status).toBe(201);
    const taskArgs = prismaMock.task.create.mock.calls[0][0].data;
    expect(taskArgs).toMatchObject({
      planId: "p_unit",
      unitId: "unit_media",
      title: "تحرير الخبر",
      recurrence: "weekly",
      priority: "high",
    });
  });

  it("refuses to create the quick task (403) when the creator cannot assign tasks", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(
      ctx({
        id: "u_head",
        roleLevel: 2,
        departmentId: "dept_media",
        flags: {
          canManageDepartmentMembers: true,
          canCreateWorkPlans: true,
          canAssignTasks: false,
          canWriteContent: true,
          canApprovePublish: false,
          canViewReports: true,
          canManageMembershipCards: false,
        },
      }) as any
    );

    const res = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "خطة", departmentId: "dept_media", taskTitle: "مهمة بلا صلاحية" }),
      })
    );
    expect(res.status).toBe(403);
    expect(prismaMock.workPlan.create).not.toHaveBeenCalled();
    expect(prismaMock.task.create).not.toHaveBeenCalled();
  });

  it("rejects a work plan whose end date precedes its start date", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    const res = await plansPOST(
      new NextRequest("http://localhost/api/work-plans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "خطة", departmentId: "dept_media", startDate: "2026-12-20", endDate: "2026-12-01" }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("end_before_start");
    expect(prismaMock.workPlan.create).not.toHaveBeenCalled();
  });
});

// ═══════════════════ 4) توزيع المسؤوليات والأحمال ═══════════════════

describe("GET /api/tasks/workload", () => {
  function mockWorkloadData() {
    prismaMock.organizationalUnit.findMany.mockResolvedValue([mediaUnit, eventsUnit]);
    prismaMock.unitAssignment.findMany.mockImplementation(async (args: any) => {
      if (args?.include?.unit?.select?.isActive) return accessRows;
      if (args?.include?.user) {
        return [
          {
            id: "as_a",
            unitId: "unit_media",
            targetType: "user",
            targetId: "u_a",
            userId: "u_a",
            position: "عضو مكتب",
            title: null,
            status: "active",
            createdAt: new Date("2026-01-01"),
            user: { id: "u_a", name: "Alice", email: "a@x.nl" },
          },
          {
            id: "as_b",
            unitId: "unit_media",
            targetType: "member",
            targetId: "m1",
            userId: null,
            position: "متطوع",
            title: null,
            status: "active",
            createdAt: new Date("2026-01-02"),
            user: null,
          },
        ];
      }
      return [];
    });
    prismaMock.member.findMany.mockResolvedValue([{ id: "m1", nameAr: "متطوع تجريبي", nameNl: null }]);
    prismaMock.task.findMany.mockResolvedValue([
      { id: "t1", status: "in_progress", dueDate: new Date(Date.now() - DAY_MS), assignedTo: "u_a", assignmentId: "as_a", unitId: "unit_media", updatedAt: new Date(), plan: null },
      { id: "t2", status: "todo", dueDate: new Date(Date.now() + 10 * DAY_MS), assignedTo: null, assignmentId: "as_b", unitId: "unit_media", updatedAt: new Date(), plan: null },
      { id: "t3", status: "todo", dueDate: null, assignedTo: null, assignmentId: null, unitId: "unit_media", updatedAt: new Date(), plan: null },
      { id: "t4", status: "done", dueDate: null, assignedTo: "u_a", assignmentId: "as_a", unitId: "unit_media", updatedAt: new Date(), plan: null },
      { id: "t5", status: "todo", dueDate: null, assignedTo: "u_z", assignmentId: null, unitId: null, updatedAt: new Date(), plan: { unitId: "unit_media" } },
    ]);
  }

  it("returns 403 for a plain member with no unit membership", async () => {
    const res = await workloadGET(new NextRequest("http://localhost/api/tasks/workload"));
    expect(res.status).toBe(403);
  });

  it("returns per-unit and per-assignee loads with a least-loaded recommendation", async () => {
    vi.mocked(getUserAuthContext).mockResolvedValue(managerCtx() as any);
    mockWorkloadData();

    const res = await workloadGET(new NextRequest("http://localhost/api/tasks/workload"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.totals).toEqual({ open: 4, overdue: 1, unassigned: 1 });

    const media = data.units.find((u: any) => u.unitId === "unit_media");
    expect(media.counts).toEqual({ open: 4, overdue: 1, unassigned: 1 });
    expect(media.recommendedAssignmentId).toBe("as_b");

    const asA = media.members.find((m: any) => m.assignmentId === "as_a");
    expect(asA).toMatchObject({ name: "Alice", recommended: false });
    expect(asA.load).toMatchObject({ open: 1, inProgress: 1, overdue: 1, doneLast30: 1 });

    const asB = media.members.find((m: any) => m.assignmentId === "as_b");
    expect(asB).toMatchObject({ name: "متطوع تجريبي", recommended: true });
    expect(asB.load).toMatchObject({ open: 1, overdue: 0 });

    const events = data.units.find((u: any) => u.unitId === "unit_events");
    expect(events.counts).toEqual({ open: 0, overdue: 0, unassigned: 0 });
    expect(events.recommendedAssignmentId).toBeNull();
  });

  it("scopes a non-manager member to their own units only", async () => {
    setAccess([accessRow("unit_media", "media", "عضو مكتب")]);
    mockWorkloadData();

    const res = await workloadGET(new NextRequest("http://localhost/api/tasks/workload"));
    expect(res.status).toBe(200);
    const unitQuery = prismaMock.organizationalUnit.findMany.mock.calls[0][0];
    expect(unitQuery.where).toMatchObject({ isActive: true, id: { in: ["unit_media"] } });

    const forbidden = await workloadGET(
      new NextRequest("http://localhost/api/tasks/workload?unitId=unit_events")
    );
    expect(forbidden.status).toBe(403);
  });
});

// ═══════════════════ 5) تذكيرات المهام المجدولة (Cron) ═══════════════════

describe("GET/POST /api/cron/tasks — scheduled reminders", () => {
  const originalSecret = process.env.CRON_SECRET;
  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  it("returns 401 without the cron secret", async () => {
    process.env.CRON_SECRET = "test-secret";
    const res = await cronTasksPOST(new NextRequest("http://localhost/api/cron/tasks", { method: "POST" }));
    expect(res.status).toBe(401);
    expect(prismaMock.task.findMany).not.toHaveBeenCalled();
  });

  it("notifies due-soon and overdue tasks once, using the assigned user or the creator", async () => {
    process.env.CRON_SECRET = "test-secret";
    const now = Date.now();
    prismaMock.task.findMany.mockResolvedValue([
      { id: "c1", title: "قريبة", status: "todo", dueDate: new Date(now + 10 * 3600_000), assignedTo: "u_a", createdBy: "u_admin", reminderLevel: 0 },
      { id: "c2", title: "متأخرة", status: "in_progress", dueDate: new Date(now - 3600_000), assignedTo: null, createdBy: "u_creator", reminderLevel: 0 },
      { id: "c3", title: "سبق تنبيهها", status: "todo", dueDate: new Date(now - 3600_000), assignedTo: "u_a", createdBy: "u_admin", reminderLevel: 2 },
      { id: "c4", title: "سبق تنبيه قريبة", status: "todo", dueDate: new Date(now + 10 * 3600_000), assignedTo: "u_a", createdBy: "u_admin", reminderLevel: 1 },
    ]);

    const res = await cronTasksGET(
      new NextRequest("http://localhost/api/cron/tasks", { headers: { "x-cron-secret": "test-secret" } })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({ status: "ok", scanned: 4, dueSoon: 1, overdue: 1, skipped: 2, notifications: 2 });

    // فلتر المرشحين في قاعدة البيانات
    const where = prismaMock.task.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ status: { not: "done" }, reminderLevel: { lt: 2 } });

    // المستوى 1 للقريبة (٤٨ ساعة) والمستوى 2 للمتأخرة، مرة واحدة فقط لكل منهما
    const updates = prismaMock.task.update.mock.calls.map((c: any[]) => [c[0].where.id, c[0].data.reminderLevel]);
    expect(updates).toEqual([
      ["c1", 1],
      ["c2", 2],
    ]);

    expect(prismaMock.notification.create).toHaveBeenCalledTimes(2);
    const first = prismaMock.notification.create.mock.calls[0][0].data;
    expect(first.userId).toBe("u_a");
    expect(first.title).toBe(getApiMessage("ar", "notification.taskDueSoon"));
    expect(first.message).toContain("قريبة");
    expect(first.link).toBe("/dashboard/v2/tasks");

    const second = prismaMock.notification.create.mock.calls[1][0].data;
    expect(second.userId).toBe("u_creator");
    expect(second.title).toBe(getApiMessage("ar", "notification.taskOverdue"));
    expect(second.message).toContain("متأخرة");
  });
});

// ═══════════════════ 6) المهام العامة: استبعاد المنجزة ═══════════════════

describe("GET /api/tasks/public", () => {
  it("excludes done tasks and exposes only public fields", async () => {
    prismaMock.task.findMany.mockResolvedValue([]);
    const res = await tasksPublicGET();
    expect(res.status).toBe(200);
    const args = prismaMock.task.findMany.mock.calls[0][0];
    expect(args.where.status.notIn).toEqual(expect.arrayContaining(["done", "completed", "closed"]));
    expect(args.select).toMatchObject({ id: true, title: true, status: true, priority: true });
    expect(args.select.assignedTo).toBeUndefined();
  });
});

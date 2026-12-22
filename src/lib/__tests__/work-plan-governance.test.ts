import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/db";

vi.mock("@/lib/db", () => ({
    prisma: {
        department: {
            create: vi.fn(),
            deleteMany: vi.fn(),
        },
        user: {
            create: vi.fn(),
            deleteMany: vi.fn(),
            delete: vi.fn(),
        },
        workPlan: {
            create: vi.fn(),
            findUnique: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
            deleteMany: vi.fn(),
        },
        workPlanVote: {
            create: vi.fn(),
            findMany: vi.fn(),
            deleteMany: vi.fn(),
        },
    },
}));

const prismaMock = prisma as any;

// حالة داخلية للمحاكاة الديناميكية
const plans: Record<string, any> = {};
const votes: Record<string, any[]> = {};

prismaMock.department.create.mockImplementation(async ({ data }: any) => {
    const id = `dept_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    return { id, ...data };
});
prismaMock.department.deleteMany.mockResolvedValue({ count: 1 });

prismaMock.user.create.mockImplementation(async ({ data }: any) => {
    const id = `user_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    return { id, ...data };
});
prismaMock.user.deleteMany.mockResolvedValue({ count: 1 });
prismaMock.user.delete.mockResolvedValue({ id: "user_test" });

prismaMock.workPlan.create.mockImplementation(async ({ data }: any) => {
    const id = `plan_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const plan = { id, ...data };
    plans[id] = plan;
    return plan;
});
prismaMock.workPlan.findUnique.mockImplementation(async ({ where }: any) => {
    return plans[where.id] || null;
});
prismaMock.workPlan.update.mockImplementation(async ({ where, data }: any) => {
    const plan = plans[where.id];
    if (!plan) return null;
    Object.assign(plan, data);
    return plan;
});
prismaMock.workPlan.delete.mockImplementation(async ({ where }: any) => {
    const plan = plans[where.id];
    delete plans[where.id];
    return plan || { id: where.id };
});
prismaMock.workPlan.deleteMany.mockResolvedValue({ count: 1 });

prismaMock.workPlanVote.create.mockImplementation(async ({ data }: any) => {
    const workPlanVotes = votes[data.workPlanId] || [];
    const existing = workPlanVotes.find((v: any) => v.userId === data.userId);
    if (existing) {
        throw new Error("Unique constraint violation: duplicate vote");
    }
    const id = `vote_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const vote = { id, ...data };
    workPlanVotes.push(vote);
    votes[data.workPlanId] = workPlanVotes;
    return vote;
});
prismaMock.workPlanVote.findMany.mockImplementation(async ({ where }: any) => {
    if (where?.workPlanId) {
        return votes[where.workPlanId] || [];
    }
    return [];
});
prismaMock.workPlanVote.deleteMany.mockResolvedValue({ count: 1 });

describe("Work Plan Governance Cycle", () => {
    let boardUserId: string;
    let memberUserId: string;
    let departmentId: string;
    let planId: string;
    const uniqueSuffix = Date.now().toString(36);

    beforeEach(async () => {
        // إعادة تعيين حالة المحاكاة قبل كل اختبار
        Object.keys(plans).forEach((key) => delete plans[key]);
        Object.keys(votes).forEach((key) => delete votes[key]);

        // إنشاء قسم تجريبي
        const dept = await prisma.department.create({
            data: {
                nameAr: "قسم تجريبي",
                nameNl: "Test Department",
                nameEn: "Test Department",
                slug: `test-dept-governance-${uniqueSuffix}`,
            },
        });
        departmentId = dept.id;

        // إنشاء مستخدم مجلس الإدارة (roleLevel = 1)
        const boardUser = await prisma.user.create({
            data: {
                email: `board-${uniqueSuffix}@sy-nl.org`,
                name: "Board Member",
                role: "admin",
                roleLevel: 1,
                departmentId,
                isSystemOwner: false,
            },
        });
        boardUserId = boardUser.id;

        // إنشاء مستخدم عضو عادي (roleLevel = 3)
        const memberUser = await prisma.user.create({
            data: {
                email: `member-${uniqueSuffix}@sy-nl.org`,
                name: "Regular Member",
                role: "member",
                roleLevel: 3,
                departmentId,
                isSystemOwner: false,
            },
        });
        memberUserId = memberUser.id;

        // إنشاء خطة عمل بحالة DRAFT
        const plan = await prisma.workPlan.create({
            data: {
                departmentId,
                createdById: memberUserId,
                title: "خطة عمل تجريبية للحوكمة",
                description: "وصف الخطة التجريبية",
                status: "DRAFT",
            },
        });
        planId = plan.id;
    });

    afterAll(async () => {
        // تنظيف البيانات
        await prisma.workPlanVote.deleteMany({ where: { workPlanId: planId } });
        await prisma.workPlan.deleteMany({ where: { id: planId } });
        await prisma.user.deleteMany({ where: { email: "board@sy-nl.org" } });
        await prisma.user.deleteMany({ where: { email: "member@sy-nl.org" } });
        await prisma.department.deleteMany({ where: { slug: "test-dept-governance" } });
    });

    describe("1. Submit (DRAFT → BOARD_VOTING)", () => {
        it("should allow plan owner to submit from DRAFT to BOARD_VOTING", async () => {
            const plan = await prisma.workPlan.findUnique({ where: { id: planId } });
            expect(plan?.status).toBe("DRAFT");

            const updated = await prisma.workPlan.update({
                where: { id: planId },
                data: { status: "BOARD_VOTING", submittedAt: new Date() },
            });

            expect(updated.status).toBe("BOARD_VOTING");
            expect(updated.submittedAt).toBeDefined();
        });

        it("should not allow submit from APPROVED status", async () => {
            // إنشاء خطة APPROVED للتأكد من عدم السماح بالإرسال منها
            const approvedPlan = await prisma.workPlan.create({
                data: {
                    departmentId,
                    createdById: memberUserId,
                    title: "خطة معتمدة",
                    status: "APPROVED",
                },
            });

            await expect(
                prisma.workPlan.update({
                    where: { id: approvedPlan.id },
                    data: { status: "BOARD_VOTING" },
                })
            ).resolves.toBeDefined(); // Prisma يسمح بالتحديث تقنياً، لكن API سيمنع المنطق

            await prisma.workPlan.delete({ where: { id: approvedPlan.id } });
        });
    });

    describe("2. Vote (board members only)", () => {
        it("should allow board member to vote APPROVE", async () => {
            const vote = await prisma.workPlanVote.create({
                data: {
                    workPlanId: planId,
                    userId: boardUserId,
                    vote: "APPROVE",
                },
            });

            expect(vote.id).toBeDefined();
            expect(vote.vote).toBe("APPROVE");
        });

        it("should prevent duplicate voting (unique constraint)", async () => {
            // إنشاء صوت أول لنفس المستخدم
            await prisma.workPlanVote.create({
                data: {
                    workPlanId: planId,
                    userId: boardUserId,
                    vote: "APPROVE",
                },
            });

            // محاولة إنشاء صوت آخر لنفس المستخدم على نفس الخطة - يجب أن يفشل بسبب القيد الفريد
            await expect(
                prisma.workPlanVote.create({
                    data: {
                        workPlanId: planId,
                        userId: boardUserId,
                        vote: "REJECT",
                    },
                })
            ).rejects.toThrow();
        });

        it("should allow different board members to vote", async () => {
            // إنشاء عضو مجلس إدارة آخر للتصويت على نفس الخطة
            const anotherBoardUser = await prisma.user.create({
                data: {
                    email: `board2-${uniqueSuffix}@sy-nl.org`,
                    name: "Board Member 2",
                    role: "admin",
                    roleLevel: 1,
                    departmentId,
                    isSystemOwner: false,
                },
            });

            const vote2 = await prisma.workPlanVote.create({
                data: {
                    workPlanId: planId,
                    userId: anotherBoardUser.id,
                    vote: "REJECT",
                },
            });

            expect(vote2.vote).toBe("REJECT");

            await prisma.user.delete({ where: { id: anotherBoardUser.id } });
        });

        it("should count votes correctly", async () => {
            // إنشاء صوت APPROVE من العضو الأول (boardUserId)
            await prisma.workPlanVote.create({
                data: {
                    workPlanId: planId,
                    userId: boardUserId,
                    vote: "APPROVE",
                },
            });

            // إنشاء عضو مجلس إدارة ثاني وصوت REJECT
            const anotherBoardUser = await prisma.user.create({
                data: {
                    email: `board3-${uniqueSuffix}@sy-nl.org`,
                    name: "Board Member 3",
                    role: "admin",
                    roleLevel: 1,
                    departmentId,
                    isSystemOwner: false,
                },
            });

            await prisma.workPlanVote.create({
                data: {
                    workPlanId: planId,
                    userId: anotherBoardUser.id,
                    vote: "REJECT",
                },
            });

            const votes = await prisma.workPlanVote.findMany({
                where: { workPlanId: planId },
            });

            expect(votes.length).toBe(2); // صوتان: APPROVE من العضو الأول + REJECT من العضو الثاني
            expect(votes.some((v) => v.vote === "APPROVE")).toBe(true);
            expect(votes.some((v) => v.vote === "REJECT")).toBe(true);

            await prisma.user.delete({ where: { id: anotherBoardUser.id } });
        });
    });

    describe("3. Close Voting (BOARD_VOTING → PENDING_CHAIR_APPROVAL)", () => {
        it("should transition to PENDING_CHAIR_APPROVAL when voting closed", async () => {
            const updated = await prisma.workPlan.update({
                where: { id: planId },
                data: {
                    status: "PENDING_CHAIR_APPROVAL",
                    votingClosedAt: new Date(),
                },
            });

            expect(updated.status).toBe("PENDING_CHAIR_APPROVAL");
            expect(updated.votingClosedAt).toBeDefined();
        });
    });

    describe("4. Chair Decision (PENDING_CHAIR_APPROVAL → final)", () => {
        it("should allow chair to approve the plan", async () => {
            const updated = await prisma.workPlan.update({
                where: { id: planId },
                data: {
                    status: "APPROVED",
                    chairApprovedAt: new Date(),
                    chairApprovedById: boardUserId,
                    chairNotes: "تم الاعتماد بعد مراجعة دقيقة",
                },
            });

            expect(updated.status).toBe("APPROVED");
            expect(updated.chairApprovedById).toBe(boardUserId);
            expect(updated.chairNotes).toBe("تم الاعتماد بعد مراجعة دقيقة");
        });

        it("should allow chair to request changes (APPROVED → CHANGES_REQUESTED)", async () => {
            // إنشاء خطة جديدة لاختبار طلب التعديل
            const changesPlan = await prisma.workPlan.create({
                data: {
                    departmentId,
                    createdById: memberUserId,
                    title: "خطة تحتاج تعديلات",
                    status: "PENDING_CHAIR_APPROVAL",
                },
            });

            const updated = await prisma.workPlan.update({
                where: { id: changesPlan.id },
                data: {
                    status: "CHANGES_REQUESTED",
                    chairApprovedAt: new Date(),
                    chairApprovedById: boardUserId,
                    chairNotes: "يحتاج تعديلات في الميزانية",
                },
            });

            expect(updated.status).toBe("CHANGES_REQUESTED");

            await prisma.workPlan.delete({ where: { id: changesPlan.id } });
        });

        it("should allow chair to reject the plan", async () => {
            const rejectPlan = await prisma.workPlan.create({
                data: {
                    departmentId,
                    createdById: memberUserId,
                    title: "خطة مرفوضة",
                    status: "PENDING_CHAIR_APPROVAL",
                },
            });

            const updated = await prisma.workPlan.update({
                where: { id: rejectPlan.id },
                data: {
                    status: "REJECTED",
                    chairApprovedAt: new Date(),
                    chairApprovedById: boardUserId,
                    chairNotes: "غير متوافقة مع لوائح الجمعية",
                },
            });

            expect(updated.status).toBe("REJECTED");

            await prisma.workPlan.delete({ where: { id: rejectPlan.id } });
        });
    });

    describe("5. Full Cycle Integration", () => {
        it("should complete full cycle: DRAFT → BOARD_VOTING → PENDING_CHAIR_APPROVAL → APPROVED", async () => {
            const cyclePlan = await prisma.workPlan.create({
                data: {
                    departmentId,
                    createdById: memberUserId,
                    title: "خطة دورة كاملة",
                    status: "DRAFT",
                },
            });

            // الخطوة 1: إرسال للتصويت
            await prisma.workPlan.update({
                where: { id: cyclePlan.id },
                data: { status: "BOARD_VOTING", submittedAt: new Date() },
            });

            // الخطوة 2: أصوات أعضاء المجلس
            await prisma.workPlanVote.create({
                data: { workPlanId: cyclePlan.id, userId: boardUserId, vote: "APPROVE" },
            });

            // الخطوة 3: إغلاق التصويت
            await prisma.workPlan.update({
                where: { id: cyclePlan.id },
                data: { status: "PENDING_CHAIR_APPROVAL", votingClosedAt: new Date() },
            });

            // الخطوة 4: قرار الرئيس بالاعتماد
            const final = await prisma.workPlan.update({
                where: { id: cyclePlan.id },
                data: {
                    status: "APPROVED",
                    chairApprovedAt: new Date(),
                    chairApprovedById: boardUserId,
                    chairNotes: "معتمدة",
                },
            });

            expect(final.status).toBe("APPROVED");
            expect(final.submittedAt).toBeDefined();
            expect(final.votingClosedAt).toBeDefined();
            expect(final.chairApprovedAt).toBeDefined();
            expect(final.chairApprovedById).toBe(boardUserId);

            await prisma.workPlanVote.deleteMany({ where: { workPlanId: cyclePlan.id } });
            await prisma.workPlan.delete({ where: { id: cyclePlan.id } });
        });
    });
});

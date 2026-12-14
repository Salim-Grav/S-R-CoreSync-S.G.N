import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * اختبارات مسارات S-03 + S-05 (حدود المعدل المشتركة + قائمة حقول الوظائف).
 * سببها: تقرير SGN الشامل — حدود `createSharedRateLimiter` لم تكن موصولة بأي مسار،
 * وPOST /api/jobs كان يمرّر كل شيء من العميل (featured/published/expiresAt/authorId) إلى قاعدة البيانات.
 *
 * تعمل الاختبارات بذاكرة الحدود المحلية (Redis غير مضبوط) وتستخدم IP/معرّفات فريدة لكل اختبار
 * حتى لا تتداخل العدّادات بين الاختبارات. اختبارات /api/health تعطّل/تفعّل Redis عبر mock.
 */

const redisMock = {
  ping: vi.fn(),
  incr: vi.fn(),
  expire: vi.fn(),
  pttl: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
};
let redisAvailable = false;

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/auth-helpers", () => ({ requireAuthorize: vi.fn(async () => true) }));
vi.mock("@/lib/mobile-auth", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/server-permissions", () => ({ getUserAuthContext: vi.fn() }));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn(async () => undefined) }));
vi.mock("@/lib/notifications/push", () => ({ sendPushToUser: vi.fn(async () => undefined) }));
vi.mock("@/lib/facebook-token", () => ({ resolveFacebookPageToken: vi.fn(async () => "") }));
vi.mock("@/lib/feature-flags", () => ({ guardFeatureApi: vi.fn(async () => null) }));
vi.mock("@/lib/redis", () => ({
  getSharedRedis: () => (redisAvailable ? redisMock : null),
  isRedisConfigured: () => redisAvailable,
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    subscriber: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn(), delete: vi.fn() },
    volunteer: { create: vi.fn(), count: vi.fn() },
    user: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    notification: { createMany: vi.fn(), create: vi.fn() },
    chatMessage: { findFirst: vi.fn(), create: vi.fn() },
    job: { create: vi.fn() },
    member: { findMany: vi.fn(), count: vi.fn() },
    survey: { findUnique: vi.fn() },
    post: { findMany: vi.fn(), count: vi.fn(), aggregate: vi.fn() },
    event: { count: vi.fn() },
  },
}));

import { getServerSession } from "next-auth";
import { getSessionUser } from "@/lib/mobile-auth";
import { getUserAuthContext } from "@/lib/server-permissions";
import { recordAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { POST as subscribePOST } from "@/app/api/subscribe/route";
import { POST as volunteerPOST } from "@/app/api/volunteer/route";
import { POST as chatSendPOST } from "@/app/api/chat/send/route";
import { POST as jobsPOST } from "@/app/api/jobs/route";
import { GET as directoryGET } from "@/app/api/members/directory/route";
import { GET as userGET } from "@/app/api/user/[id]/route";
import { GET as surveyResultsGET } from "@/app/api/surveys/results/route";
import { GET as statsGET } from "@/app/api/stats/route";
import { GET as mobileNewsGET } from "@/app/api/mobile/news/route";
import { GET as healthGET } from "@/app/api/health/route";
import { DAY_MS } from "@/lib/endpoint-limits";

let seq = 0;
const uid = (prefix: string) => `${prefix}-${Date.now()}-${++seq}`;

const mockedSession = vi.mocked(getServerSession);
const mockedSessionUser = vi.mocked(getSessionUser);
const mockedAuthContext = vi.mocked(getUserAuthContext);

function getReq(url: string, ip: string) {
  return new NextRequest(url, { method: "GET", headers: { "x-forwarded-for": ip } });
}
function postReq(url: string, body: unknown, ip: string) {
  return new NextRequest(url, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
  });
}

function ctxFor(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    name: "Test User",
    email: null,
    role: "member",
    roleLevel: 3,
    departmentId: null,
    subRoleTitle: "",
    status: "active",
    isSystemOwner: false,
    flags: {},
    ...over,
  };
}

const VALID_JOB = {
  title: "Senior Developer",
  description: "We are hiring a senior developer for our team in Amsterdam.",
  company: "SGN",
  city: "Amsterdam",
  remote: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  redisAvailable = false;
  delete process.env.CRON_SECRET;
  delete process.env.SGN_ADMIN_SECRET;

  vi.mocked(prisma.subscriber.findUnique).mockResolvedValue(null as any);
  vi.mocked(prisma.subscriber.create).mockResolvedValue({ id: "sub-1" } as any);
  vi.mocked(prisma.volunteer.create).mockResolvedValue({ id: "vol-1" } as any);
  vi.mocked(prisma.volunteer.count).mockResolvedValue(0 as any);
  vi.mocked(prisma.user.findMany).mockResolvedValue([] as any);
  vi.mocked(prisma.user.findUnique).mockResolvedValue(null as any);
  vi.mocked(prisma.user.count).mockResolvedValue(1 as any);
  vi.mocked(prisma.notification.createMany).mockResolvedValue({ count: 0 } as any);
  vi.mocked(prisma.notification.create).mockResolvedValue({ id: "notif-1" } as any);
  vi.mocked(prisma.chatMessage.findFirst).mockResolvedValue(null as any);
  vi.mocked(prisma.chatMessage.create).mockImplementation(async ({ data }: any) => ({ id: "msg-1", ...data }));
  vi.mocked(prisma.job.create).mockImplementation(async ({ data }: any) => ({ id: "job-1", ...data }));
  vi.mocked(prisma.member.findMany).mockResolvedValue([] as any);
  vi.mocked(prisma.member.count).mockResolvedValue(0 as any);
  vi.mocked(prisma.survey.findUnique).mockResolvedValue(null as any);
  vi.mocked(prisma.post.findMany).mockResolvedValue([] as any);
  vi.mocked(prisma.post.count).mockResolvedValue(0 as any);
  vi.mocked(prisma.post.aggregate).mockResolvedValue({ _sum: { views: 0 } } as any);
  vi.mocked(prisma.event.count).mockResolvedValue(0 as any);

  mockedSession.mockResolvedValue(null as any);
  mockedSessionUser.mockResolvedValue(null as any);
  mockedAuthContext.mockResolvedValue(null as any);
  redisMock.ping.mockResolvedValue("PONG");
});

afterEach(() => {
  redisAvailable = false;
});

/* ───────────────────────────── POST /api/subscribe ───────────────────────────── */
describe("S-03: POST /api/subscribe — 10 طلبات/10 دقائق لكل IP", () => {
  it("11 طلبًا خلال دقيقة من نفس IP: أول 10 تنجح والـ 11 → 429 مع Retry-After", async () => {
    const ip = uid("ip-sub");
    for (let i = 0; i < 10; i++) {
      const res = await subscribePOST(postReq("http://localhost/api/subscribe", { email: `u${i}@example.com` }, ip));
      expect(res.status).toBe(200);
    }
    const blocked = await subscribePOST(postReq("http://localhost/api/subscribe", { email: "u11@example.com" }, ip));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(prisma.subscriber.create).toHaveBeenCalledTimes(10);
  });

  it("IP آخر يمرّ رغم استنفاد الأول، وبريد غير صالح → 400 وليس 500", async () => {
    const ip = uid("ip-sub-a");
    for (let i = 0; i < 10; i++) {
      await subscribePOST(postReq("http://localhost/api/subscribe", { email: `a${i}@example.com` }, ip));
    }
    const other = await subscribePOST(postReq("http://localhost/api/subscribe", { email: "other@example.com" }, uid("ip-sub-b")));
    expect(other.status).toBe(200);

    const bad = await subscribePOST(postReq("http://localhost/api/subscribe", { email: "not-an-email" }, uid("ip-sub-c")));
    expect(bad.status).toBe(400);

    const broken = await subscribePOST(postReq("http://localhost/api/subscribe", "{not valid json", uid("ip-sub-d")));
    expect(broken.status).toBe(400);
  });
});

/* ───────────────────────────── POST /api/volunteer ───────────────────────────── */
describe("S-03: POST /api/volunteer — 5 طلبات/10 دقائق لكل IP + 3 يوميًا لكل بريد", () => {
  it("6 طلبات من نفس IP → الطلب السادس 429", async () => {
    const ip = uid("ip-vol");
    for (let i = 0; i < 5; i++) {
      const res = await volunteerPOST(
        postReq("http://localhost/api/volunteer", { name: "Vol", email: `vol${i}-${ip}@example.com` }, ip)
      );
      expect(res.status).toBe(200);
    }
    const blocked = await volunteerPOST(
      postReq("http://localhost/api/volunteer", { name: "Vol", email: `vol6-${ip}@example.com` }, ip)
    );
    expect(blocked.status).toBe(429);
    expect(prisma.volunteer.create).toHaveBeenCalledTimes(5);
  });

  it("نفس البريد من 4 عناوين IP مختلفة: الرابع → 429 (حدّ يومي للبريد)", async () => {
    const email = `same-${uid("vol")}@example.com`;
    for (let i = 0; i < 3; i++) {
      const res = await volunteerPOST(postReq("http://localhost/api/volunteer", { name: "Vol", email }, uid("ip-vol-mail")));
      expect(res.status).toBe(200);
    }
    const blocked = await volunteerPOST(postReq("http://localhost/api/volunteer", { name: "Vol", email }, uid("ip-vol-mail")));
    expect(blocked.status).toBe(429);
  });

  it("حقول ناقصة أو أنواع خاطئة → 400 نظيف", async () => {
    const res = await volunteerPOST(postReq("http://localhost/api/volunteer", { name: 123, email: "x@example.com" }, uid("ip-vol-bad")));
    expect(res.status).toBe(400);
    const missing = await volunteerPOST(postReq("http://localhost/api/volunteer", { name: "Vol" }, uid("ip-vol-bad")));
    expect(missing.status).toBe(400);
  });
});

/* ───────────────────────────── POST /api/chat/send ───────────────────────────── */
describe("S-03: POST /api/chat/send — 30 رسالة/دقيقة + التحقق من المستقبل", () => {
  const acceptedReceiver = {
    id: "receiver-accepted",
    role: "member",
    roleLevel: 3,
    status: "active",
    members: { id: "m-1", status: "accepted", isServiceProvider: false },
  };

  it("31 رسالة في دقيقة من نفس المستخدم: أول 30 → 201 والـ 31 → 429", async () => {
    const sender = uid("chat-sender");
    const ip = uid("ip-chat");
    mockedSessionUser.mockResolvedValue({ id: sender, name: "Sender" } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...acceptedReceiver, id: uid("recv") } as any);

    for (let i = 0; i < 30; i++) {
      const res = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "recv-x", message: `hello ${i}` }, ip));
      expect(res.status).toBe(201);
    }
    const blocked = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "recv-x", message: "hello 31" }, ip));
    expect(blocked.status).toBe(429);
    expect(prisma.chatMessage.create).toHaveBeenCalledTimes(30);
  });

  it("5 طلبات لمستقبل غير موجود → 404 (وليس 500) ولا تُنشأ رسائل", async () => {
    const sender = uid("chat-sender-missing");
    mockedSessionUser.mockResolvedValue({ id: sender, name: "Sender" } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null as any);

    for (let i = 0; i < 5; i++) {
      const res = await chatSendPOST(
        postReq("http://localhost/api/chat/send", { receiverId: uid("ghost"), message: "مرحبا" }, uid("ip-chat-miss"))
      );
      expect(res.status).toBe(404);
      expect(res.status).not.toBe(500);
    }
    expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it("مستقبل موقوف → 404", async () => {
    mockedSessionUser.mockResolvedValue({ id: uid("chat-sender-susp"), name: "Sender" } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ ...acceptedReceiver, id: "susp", status: "suspended" } as any);
    const res = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "susp", message: "hi" }, uid("ip-chat-susp")));
    expect(res.status).toBe(404);
  });

  it("إرسال لنفس المستخدم → 400", async () => {
    const sender = uid("chat-self");
    mockedSessionUser.mockResolvedValue({ id: sender, name: "Sender" } as any);
    const res = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: sender, message: "hi" }, uid("ip-chat-self")));
    expect(res.status).toBe(400);
  });

  it("عضو غير مقبول وليس مزوّد خدمة ولا من الطاقم وبلا محادثة سابقة → 403", async () => {
    mockedSessionUser.mockResolvedValue({ id: uid("chat-sender-deny"), name: "Sender" } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "plain-user",
      role: "member",
      roleLevel: 5,
      status: "active",
      members: { id: "m-2", status: "pending", isServiceProvider: false },
    } as any);
    vi.mocked(prisma.chatMessage.findFirst).mockResolvedValue(null as any);

    const res = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "plain-user", message: "hi" }, uid("ip-chat-deny")));
    expect(res.status).toBe(403);
    expect(prisma.chatMessage.create).not.toHaveBeenCalled();
  });

  it("محادثة سابقة تسمح بالمراسلة → 201", async () => {
    mockedSessionUser.mockResolvedValue({ id: uid("chat-sender-old"), name: "Sender" } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "plain-user-2",
      role: "member",
      roleLevel: 5,
      status: "active",
      members: null,
    } as any);
    vi.mocked(prisma.chatMessage.findFirst).mockResolvedValue({ id: "old-msg" } as any);

    const res = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "plain-user-2", message: "hi again" }, uid("ip-chat-old")));
    expect(res.status).toBe(201);
  });

  it("مزوّد خدمة أو من الطاقم مسموح بهما دون محادثة سابقة → 201", async () => {
    mockedSessionUser.mockResolvedValue({ id: uid("chat-sender-staff"), name: "Sender" } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "staff-1",
      role: "admin",
      roleLevel: 1,
      status: "active",
      members: null,
    } as any);
    const res = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "staff-1", message: "hello" }, uid("ip-chat-staff")));
    expect(res.status).toBe(201);
  });

  it("غير مصادق → 401، ورسالة فارغة → 400", async () => {
    mockedSessionUser.mockResolvedValue(null as any);
    const unauth = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "x", message: "hi" }, uid("ip-chat-unauth")));
    expect(unauth.status).toBe(401);

    mockedSessionUser.mockResolvedValue({ id: uid("chat-sender-empty"), name: "Sender" } as any);
    const empty = await chatSendPOST(postReq("http://localhost/api/chat/send", { receiverId: "x", message: "   " }, uid("ip-chat-empty")));
    expect(empty.status).toBe(400);
  });
});

/* ───────────────────────────── POST /api/jobs (S-05) ───────────────────────────── */
describe("S-05: POST /api/jobs — قائمة حقول مسموحة + تحقق نظيف + حدّ 3 يوميًا", () => {
  it("عضو عادي يرسل featured/published/expiresAt/authorId/حقول دخيلة → تُتجاهل وتُضبط خادميًا", async () => {
    const memberId = uid("jobs-member");
    mockedSessionUser.mockResolvedValue({ id: memberId, name: "Member" } as any);
    mockedAuthContext.mockResolvedValue(ctxFor(memberId, { role: "member", roleLevel: 3 }) as any);

    const before = Date.now();
    const res = await jobsPOST(
      postReq(
        "http://localhost/api/jobs",
        {
          ...VALID_JOB,
          featured: true,
          published: true,
          expiresAt: new Date(Date.now() + 365 * DAY_MS).toISOString(),
          authorId: "attacker",
          isActive: true,
          views: 99999,
        },
        uid("ip-jobs-member")
      )
    );
    expect(res.status).toBe(200);

    const data = vi.mocked(prisma.job.create).mock.calls[0][0].data as any;
    expect(data.featured).toBe(false);
    expect(data.published).toBe(false);
    expect(data.authorId).toBe(memberId);
    expect(data).not.toHaveProperty("isActive");
    expect(data).not.toHaveProperty("views");
    // expiresAt = الآن + 30 يومًا (يُتجاهل ما أرسله العضو)
    const exp = (data.expiresAt as Date).getTime();
    expect(exp).toBeGreaterThanOrEqual(before + 30 * DAY_MS - 1000);
    expect(exp).toBeLessThanOrEqual(Date.now() + 30 * DAY_MS + 1000);
    // audit
    expect(recordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ userId: memberId, action: "job.create", targetTable: "Job" })
    );
  });

  it("الفريق القيادي (roleLevel=1) يستطيع تمرير featured/published/expiresAt", async () => {
    const leaderId = uid("jobs-leader");
    mockedSessionUser.mockResolvedValue({ id: leaderId, name: "Leader" } as any);
    mockedAuthContext.mockResolvedValue(
      ctxFor(leaderId, { role: "admin", roleLevel: 1, isSystemOwner: true }) as any
    );
    const expiresAt = new Date(Date.now() + 10 * DAY_MS).toISOString();

    const res = await jobsPOST(
      postReq(
        "http://localhost/api/jobs",
        { ...VALID_JOB, featured: true, published: true, expiresAt },
        uid("ip-jobs-leader")
      )
    );
    expect(res.status).toBe(200);
    const data = vi.mocked(prisma.job.create).mock.calls[0][0].data as any;
    expect(data.featured).toBe(true);
    expect(data.published).toBe(true);
    expect((data.expiresAt as Date).toISOString()).toBe(expiresAt);
  });

  it("أنواع غير صالحة → 400 نظيف (remote نص، expiresAt غير صالح/ماضٍ/بعيد، JSON مكسور)", async () => {
    const leaderCtx = async () => {
      const leaderId = uid("jobs-leader-bad");
      mockedSessionUser.mockResolvedValue({ id: leaderId, name: "Leader" } as any);
      mockedAuthContext.mockResolvedValue(ctxFor(leaderId, { role: "admin", roleLevel: 1, isSystemOwner: true }) as any);
    };
    // كل محاولة بمستخدم/IP جديد كي لا يستهلك حدّ اليوم (3) المحاولات الفاشلة
    const attempt = async (body: unknown) => {
      await leaderCtx();
      return jobsPOST(postReq("http://localhost/api/jobs", body, uid("ip-jobs-bad")));
    };

    expect((await attempt({ ...VALID_JOB, remote: "yes" })).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, expiresAt: "not-a-date" })).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, expiresAt: new Date(Date.now() - DAY_MS).toISOString() })).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, expiresAt: new Date(Date.now() + 365 * DAY_MS).toISOString() })).status).toBe(400);
    expect((await attempt("{broken")).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, title: 12345 })).status).toBe(400);
    expect(prisma.job.create).not.toHaveBeenCalled();
  });

  it("حقول مطلوبة ناقصة/قصيرة → 400، وغير مصادق → 401", async () => {
    const attempt = async (body: unknown) => {
      const memberId = uid("jobs-member-short");
      mockedSessionUser.mockResolvedValue({ id: memberId, name: "Member" } as any);
      mockedAuthContext.mockResolvedValue(ctxFor(memberId) as any);
      return jobsPOST(postReq("http://localhost/api/jobs", body, uid("ip-jobs-short")));
    };

    expect((await attempt({ ...VALID_JOB, title: "" })).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, title: "ab" })).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, description: "short" })).status).toBe(400);
    expect((await attempt({ ...VALID_JOB, title: "x".repeat(200) })).status).toBe(400);
    expect(prisma.job.create).not.toHaveBeenCalled();

    mockedSessionUser.mockResolvedValue(null as any);
    expect((await jobsPOST(postReq("http://localhost/api/jobs", VALID_JOB, uid("ip-jobs-unauth")))).status).toBe(401);
  });

  it("الرابع في اليوم لنفس المستخدم → 429", async () => {
    const memberId = uid("jobs-member-limit");
    mockedSessionUser.mockResolvedValue({ id: memberId, name: "Member" } as any);
    mockedAuthContext.mockResolvedValue(ctxFor(memberId) as any);
    const ip = uid("ip-jobs-limit");
    for (let i = 0; i < 3; i++) {
      const res = await jobsPOST(postReq("http://localhost/api/jobs", { ...VALID_JOB, title: `Job number ${i}` }, ip));
      expect(res.status).toBe(200);
    }
    const blocked = await jobsPOST(postReq("http://localhost/api/jobs", { ...VALID_JOB, title: "Job number 4" }, ip));
    expect(blocked.status).toBe(429);
    expect(prisma.job.create).toHaveBeenCalledTimes(3);
  });
});

/* ───────────────────────────── قراءات عامة (S-03) ───────────────────────────── */
describe("S-03: القراءات العامة — حدّ لكل IP وترقيم إجباري", () => {
  it("GET /api/members/directory: 61 طلبًا → 61st 429، والترقيم يُقصّ (page ≥ 1، limit ≤ 50)", async () => {
    const ip = uid("ip-dir");
    const first = await directoryGET(getReq("http://localhost/api/members/directory?page=-5&limit=999", ip));
    expect(first.status).toBe(200);
    const json = await first.json();
    expect(json.page).toBe(1);
    expect(json.limit).toBe(50);
    const args = vi.mocked(prisma.member.findMany).mock.calls[0][0] as any;
    expect(args.skip).toBe(0);
    expect(args.take).toBe(50);

    const defaults = await directoryGET(getReq("http://localhost/api/members/directory?page=abc&limit=xyz", ip));
    expect(defaults.status).toBe(200);
    const defaultsJson = await defaults.json();
    expect(defaultsJson.page).toBe(1);
    expect(defaultsJson.limit).toBe(20);

    for (let i = 2; i < 60; i++) {
      const res = await directoryGET(getReq("http://localhost/api/members/directory", ip));
      expect(res.status).toBe(200);
    }
    const blocked = await directoryGET(getReq("http://localhost/api/members/directory", ip));
    expect(blocked.status).toBe(429);
  });

  it("GET /api/user/[id]: 121 طلبًا من نفس IP → 121st 429", async () => {
    const ip = uid("ip-user");
    const call = () => userGET(getReq("http://localhost/api/user/u-public", ip), { params: Promise.resolve({ id: "u-public" }) });
    for (let i = 0; i < 120; i++) {
      const res = await call();
      expect(res.status).toBe(404); // المستخدم غير موجود في الـ mock لكن الطلب سليم
    }
    expect((await call()).status).toBe(429);
  });

  it("GET /api/surveys/results: 61 طلبًا → 61st 429", async () => {
    const ip = uid("ip-survey");
    for (let i = 0; i < 60; i++) {
      const res = await surveyResultsGET(getReq("http://localhost/api/surveys/results?surveyId=s1", ip));
      expect(res.status).toBe(404);
    }
    expect((await surveyResultsGET(getReq("http://localhost/api/surveys/results?surveyId=s1", ip))).status).toBe(429);
  });

  it("GET /api/stats: 60 نجاح ثم 429، والإحصاءات تُحسب", async () => {
    vi.mocked(prisma.post.count).mockResolvedValue(4 as any);
    vi.mocked(prisma.member.count).mockResolvedValue(10 as any);
    vi.mocked(prisma.event.count).mockResolvedValue(2 as any);
    vi.mocked(prisma.post.aggregate).mockResolvedValue({ _sum: { views: 77 } } as any);
    const ip = uid("ip-stats");
    const first = await statsGET(getReq("http://localhost/api/stats", ip));
    expect(first.status).toBe(200);
    const json = await first.json();
    expect(json).toMatchObject({ posts: 4, users: 10, events: 2, totalViews: 77 });
    for (let i = 1; i < 60; i++) {
      expect((await statsGET(getReq("http://localhost/api/stats", ip))).status).toBe(200);
    }
    expect((await statsGET(getReq("http://localhost/api/stats", ip))).status).toBe(429);
  });

  it("GET /api/mobile/news: 121 طلبًا → 121st 429", async () => {
    const ip = uid("ip-news");
    const call = () => mobileNewsGET(getReq("http://localhost/api/mobile/news?locale=ar&limit=10", ip));
    for (let i = 0; i < 120; i++) {
      const res = await call();
      expect(res.status).toBe(200);
    }
    expect((await call()).status).toBe(429);
  });
});

/* ───────────────────────────── GET /api/health ───────────────────────────── */
describe("S-03: /api/health — rateLimit.store", () => {
  it("بلا Redis: store = memory وconfigured = false", async () => {
    redisAvailable = false;
    const res = await healthGET(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.rateLimit).toEqual({ store: "memory", configured: false });
    expect(json.checks.redis).toBeUndefined();
  });

  it("مع Redis متصل: store = redis وconfigured = true وchecks.redis.status = ok", async () => {
    redisAvailable = true;
    redisMock.ping.mockResolvedValue("PONG");
    const res = await healthGET(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.rateLimit).toEqual({ store: "redis", configured: true });
    expect(json.checks.redis.status).toBe("ok");
    expect(json.status).toBe("ok");
    expect(redisMock.ping).toHaveBeenCalled();
  });

  it("Redis مضبوط لكنه يفشل: store = memory، الحالة degraded، ولا يتسرب نص الخطأ للعامة", async () => {
    redisAvailable = true;
    redisMock.ping.mockRejectedValue(new Error("ECONNREFUSED 10.0.0.5:6379 secret-host"));
    const res = await healthGET(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("degraded");
    expect(json.rateLimit).toEqual({ store: "memory", configured: true });
    expect(json.checks.redis.status).toBe("error");
    expect(json.checks.redis.error).toBeUndefined();
    expect(JSON.stringify(json)).not.toContain("secret-host");
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * اختبارات إغلاق S-01:
 * - POST /api/otp/verify يُصدر توكن إثبات ملكية عشوائيًا (يُخزَّن هاشه فقط).
 * - POST /api/member يرفض أي طلب بلا توكن صالح مطابق للهاتف/البريد، ويستهلكه مرة واحدة.
 * - لا ربط لحساب قائم ولا إنشاء مستخدم بمجرد بريد مكتوب في النموذج.
 * - syncMemberApproval لا يلمس حساب صاحب البريد إن لم تُثبت ملكية البريد.
 */

const { prismaMock, getServerSessionMock } = vi.hoisted(() => ({
  prismaMock: {
    member: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    notification: { createMany: vi.fn() },
    otpCode: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    appSetting: { findUnique: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
  },
  getServerSessionMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("next-auth", () => ({ getServerSession: getServerSessionMock, default: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/email", () => ({
  sendAdminNotificationEmail: vi.fn().mockResolvedValue(undefined),
  sendMemberConfirmationEmail: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/whatsapp", () => ({
  sendMemberConfirmationWhatsApp: vi.fn().mockResolvedValue(undefined),
  sendAdminNewMemberWhatsApp: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/telegram", () => ({ sendTelegramNotification: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { POST as applyMember } from "@/app/api/member/route";
import { POST as verifyOtp } from "@/app/api/otp/verify/route";
import { getApiMessage } from "@/lib/api-messages";
import { syncMemberApproval } from "../member-activation";
import {
  OTP_VERIFICATION_TTL_MS,
  hashOtpVerificationToken,
  normalizeOtpIdentifier,
} from "../otp-verification";

const VALID_TOKEN = "k".repeat(43);
let ipSeq = 0;

function nextIp() {
  ipSeq += 1;
  return `10.20.${Math.floor(ipSeq / 250)}.${(ipSeq % 250) + 1}`;
}

function jsonReq(path: string, body: unknown, ip = nextIp()) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function applicationBody(overrides: Record<string, unknown> = {}) {
  return {
    nameAr: "أحمد محمد",
    nameNl: "Ahmad Mohammad",
    birthYear: "1992",
    gender: "ذكر",
    originCity: "دمشق",
    whatsapp: "+31 6 1234 5678",
    email: "ahmad@example.com",
    nlProvincie: "Noord-Holland",
    nlCity: "Amsterdam",
    agreed: true,
    verificationToken: VALID_TOKEN,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.RECAPTCHA_SECRET_KEY;
  getServerSessionMock.mockResolvedValue(null);
  prismaMock.member.findFirst.mockResolvedValue(null);
  prismaMock.member.findUnique.mockResolvedValue(null);
  prismaMock.member.findMany.mockResolvedValue([]);
  prismaMock.member.create.mockImplementation(async ({ data }: any) => ({ id: "m-new", ...data }));
  prismaMock.member.update.mockResolvedValue({});
  prismaMock.user.findUnique.mockResolvedValue(null);
  prismaMock.user.findFirst.mockResolvedValue(null);
  prismaMock.user.findMany.mockResolvedValue([]);
  prismaMock.user.create.mockImplementation(async ({ data }: any) => ({ id: "u-new", ...data }));
  prismaMock.user.update.mockResolvedValue({});
  prismaMock.notification.createMany.mockResolvedValue({ count: 0 });
  prismaMock.otpCode.findFirst.mockResolvedValue(null);
  prismaMock.otpCode.update.mockResolvedValue({});
  prismaMock.otpCode.updateMany.mockResolvedValue({ count: 0 });
  prismaMock.appSetting.findUnique.mockResolvedValue(null);
  prismaMock.appSetting.upsert.mockResolvedValue({});
  prismaMock.appSetting.delete.mockResolvedValue({});
});

describe("POST /api/member — إثبات ملكية وسيلة التواصل من طرف الخادم", () => {
  it("يرفض الطلب بلا توكن تحقق ولا يكتب شيئًا", async () => {
    const res = await applyMember(jsonReq("/api/member", applicationBody({ verificationToken: undefined })));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe(getApiMessage("ar", "api.otpVerificationRequired"));
    expect(prismaMock.otpCode.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.otpCode.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.member.create).not.toHaveBeenCalled();
  });

  it("يرفض توكنًا غير معروف أو منتهي الصلاحية (يبحث بالهاش + عدم الاستهلاك + الصلاحية)", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue(null);
    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(403);
    expect(prismaMock.otpCode.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tokenHash: hashOtpVerificationToken(VALID_TOKEN),
          consumedAt: null,
          tokenExpiresAt: { gte: expect.any(Date) },
        }),
      })
    );
    expect(prismaMock.otpCode.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.member.create).not.toHaveBeenCalled();
  });

  it("يرفض توكنًا صالحًا إذا كان معرّف الرمز لا يطابق هاتف الطلب ولا بريده", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-x", identifier: "+31600000000" });
    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(403);
    expect(prismaMock.otpCode.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.member.create).not.toHaveBeenCalled();
  });

  it("يقبل توكنًا صالحًا مطابقًا للهاتف: ينشئ العضوية بلا إنشاء مستخدم ولا ربط بالبريد", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-1", identifier: "+31612345678" });
    prismaMock.otpCode.updateMany.mockResolvedValue({ count: 1 });

    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(200);

    // استهلاك ذرّي بشرط consumedAt = null
    expect(prismaMock.otpCode.updateMany).toHaveBeenCalledWith({
      where: { id: "otp-1", consumedAt: null },
      data: { consumedAt: expect.any(Date) },
    });

    const data = prismaMock.member.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      whatsapp: "+31 6 1234 5678",
      email: "ahmad@example.com",
      userId: null,
      verifiedIdentifier: "+31612345678",
      verifiedChannel: "whatsapp",
      status: "pending",
    });

    // لم يعد هناك إنشاء مستخدم pending من نموذج عام
    expect(prismaMock.user.create).not.toHaveBeenCalled();
    // فحص البريد يقتصر على وجود الحساب (بلا ربط)
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { email: "ahmad@example.com" },
      select: { id: true },
    });
  });

  it("لا يسمح بإعادة استخدام التوكن (سباق/تكرار): updateMany يعيد count=0", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-1", identifier: "+31612345678" });
    prismaMock.otpCode.updateMany.mockResolvedValue({ count: 0 });
    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe(getApiMessage("ar", "api.otpVerificationRequired"));
    expect(prismaMock.member.create).not.toHaveBeenCalled();
  });

  it("يرفض بريد حساب موجود إذا وُثّق الطلب بالهاتف فقط ولا يستهلك التوكن", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-1", identifier: "+31612345678" });
    prismaMock.user.findUnique.mockResolvedValue({ id: "victim-user" });

    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(getApiMessage("ar", "api.emailLinkedToAccount"));
    expect(prismaMock.otpCode.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.member.create).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("يقبل بريد حساب موجود إذا أثبت مقدّم الطلب ملكيته للبريد عبر OTP (الربط يُحسم عند الاعتماد)", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-2", identifier: "ahmad@example.com" });
    prismaMock.user.findUnique.mockResolvedValue({ id: "victim-user" });
    prismaMock.otpCode.updateMany.mockResolvedValue({ count: 1 });

    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(200);
    const data = prismaMock.member.create.mock.calls[0][0].data;
    expect(data.userId).toBeNull();
    expect(data.verifiedChannel).toBe("email");
    expect(data.verifiedIdentifier).toBe("ahmad@example.com");
    expect(prismaMock.user.create).not.toHaveBeenCalled();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it("يرفض بريدًا له طلب انتساب سابق برسالة واضحة (بدل 500) دون استهلاك التوكن", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-1", identifier: "+31612345678" });
    prismaMock.member.findFirst.mockImplementation(async (args: any) => (args?.where?.email ? { id: "m-old" } : null));

    const res = await applyMember(jsonReq("/api/member", applicationBody()));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(getApiMessage("ar", "api.memberEmailAlreadyRegistered"));
    expect(prismaMock.otpCode.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.member.create).not.toHaveBeenCalled();
  });

  it("عضو مسجّل الدخول: يُربط الطلب بحسابه ويُحدَّث موقعه وهاتفه الموثّق", async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: "u-session", email: "s@example.com" } });
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-3", identifier: "+31612345678" });
    prismaMock.otpCode.updateMany.mockResolvedValue({ count: 1 });

    const res = await applyMember(jsonReq("/api/member", applicationBody({ email: "ignored@example.com" })));
    expect(res.status).toBe(200);
    const data = prismaMock.member.create.mock.calls[0][0].data;
    expect(data.userId).toBe("u-session");
    expect(data.email).toBe("s@example.com");
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "u-session" },
      data: { provinceCode: "NL-NH", location: "Amsterdam", phone: "+31 6 1234 5678" },
    });
  });
});

describe("POST /api/otp/verify — إصدار توكن إثبات الملكية", () => {
  it("بعد رمز صحيح: يعيد توكنًا عشوائيًا ويخزّن هاشه فقط مع صلاحية قصيرة", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue({ id: "otp-9", identifier: "+31612345678" });
    const before = Date.now();

    const res = await verifyOtp(jsonReq("/api/otp/verify", { identifier: " +31 6 1234 5678 ", code: "123456" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.verified).toBe(true);
    expect(typeof json.verificationToken).toBe("string");
    expect(json.verificationToken.length).toBeGreaterThanOrEqual(40);

    // المعرّف يُوحَّد قبل البحث (الهاتف نفسه المُخزَّن عند /api/otp/send)
    expect(prismaMock.otpCode.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ identifier: "+31612345678", code: "123456", used: false }),
      })
    );

    const update = prismaMock.otpCode.update.mock.calls[0][0];
    expect(update.where).toEqual({ id: "otp-9" });
    expect(update.data.used).toBe(true);
    expect(update.data.verifiedAt).toBeInstanceOf(Date);
    expect(update.data.tokenHash).toBe(hashOtpVerificationToken(json.verificationToken));
    // التوكن الخام لا يُكتب في قاعدة البيانات
    expect(JSON.stringify(update.data)).not.toContain(json.verificationToken);

    const ttl = update.data.tokenExpiresAt.getTime() - before;
    expect(ttl).toBeGreaterThan(OTP_VERIFICATION_TTL_MS - 5_000);
    expect(ttl).toBeLessThanOrEqual(OTP_VERIFICATION_TTL_MS + 5_000);
  });

  it("رمز خاطئ: لا يُصدر توكنًا (400) ولا يُحدَّث أي صف", async () => {
    prismaMock.otpCode.findFirst.mockResolvedValue(null);
    prismaMock.appSetting.findUnique.mockResolvedValue({ value: "1" });
    const res = await verifyOtp(jsonReq("/api/otp/verify", { identifier: "ahmad@example.com", code: "000000" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.verificationToken).toBeUndefined();
    expect(prismaMock.otpCode.update).not.toHaveBeenCalled();
  });
});

describe("syncMemberApproval — لا اختطاف لحساب قائم بالبريد غير الموثّق", () => {
  const baseMember = {
    id: "m-10",
    memberNumber: null,
    nameAr: "أحمد محمد",
    nameNl: "Ahmad Mohammad",
    email: "victim@example.com",
    whatsapp: "+31612345678",
    nlProvincie: "Utrecht",
    nlCity: "Utrecht",
    status: "pending",
    userId: null,
    verifiedIdentifier: "+31612345678",
    verifiedChannel: "whatsapp",
  };

  it("التحقق بالواتساب: لا يلمس حساب صاحب البريد الموجود ويُنشئ حسابًا بلا بريد", async () => {
    prismaMock.member.findUnique.mockResolvedValue(baseMember);
    prismaMock.member.findFirst.mockResolvedValue({ memberNumber: 5 });
    prismaMock.user.findMany.mockResolvedValue([]);
    prismaMock.user.findUnique.mockResolvedValue({ id: "victim", membershipNumber: "SGN-0001" });
    prismaMock.user.create.mockResolvedValue({ id: "u-created" });

    const result = await syncMemberApproval({ memberId: "m-10", nextStatus: "accepted" });
    expect(result?.status).toBe("active");
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(prismaMock.user.create.mock.calls[0][0].data.email).toBeNull();
    expect(prismaMock.member.update).toHaveBeenCalledWith({
      where: { id: "m-10" },
      data: { memberNumber: 6, userId: "u-created" },
    });
  });

  it("التحقق بالبريد المطابق: يُربط بالحساب القائم ويُفعَّل", async () => {
    prismaMock.member.findUnique.mockResolvedValue({
      ...baseMember,
      email: "ahmad@example.com",
      verifiedIdentifier: "ahmad@example.com",
      verifiedChannel: "email",
    });
    prismaMock.member.findFirst.mockResolvedValue({ memberNumber: 5 });
    prismaMock.user.findMany.mockResolvedValue([{ membershipNumber: "SGN-0007" }]);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u-owner", membershipNumber: "SGN-0007" });

    const result = await syncMemberApproval({ memberId: "m-10", nextStatus: "accepted" });
    expect(result?.status).toBe("active");
    expect(prismaMock.user.create).not.toHaveBeenCalled();
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "u-owner" },
      data: expect.objectContaining({
        status: "active",
        membershipNumber: "SGN-0007",
        provinceCode: "NL-UT",
      }),
    });
    expect(prismaMock.member.update).toHaveBeenCalledWith({
      where: { id: "m-10" },
      data: { memberNumber: 8, userId: "u-owner" },
    });
  });
});

describe("otp-verification — أدوات مساعدة", () => {
  it("normalizeOtpIdentifier يوحّد الهاتف والبريد", () => {
    expect(normalizeOtpIdentifier(" +31 6-1234.5678 ")).toBe("+31612345678");
    expect(normalizeOtpIdentifier("Ahmad@Example.COM ")).toBe("ahmad@example.com");
    expect(normalizeOtpIdentifier("(020) 123 45 67")).toBe("0201234567");
    expect(normalizeOtpIdentifier("")).toBe("");
    expect(normalizeOtpIdentifier(null)).toBe("");
    expect(normalizeOtpIdentifier(12345)).toBe("");
  });

  it("hashOtpVerificationToken حتمي بطول 64 ولا يعيد التوكن الخام", () => {
    const h1 = hashOtpVerificationToken("token-a");
    const h2 = hashOtpVerificationToken("token-a");
    const h3 = hashOtpVerificationToken("token-b");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });
});

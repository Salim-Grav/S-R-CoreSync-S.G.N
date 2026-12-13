import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    boardMember: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { prisma } from "@/lib/db";
import { autoLinkByEmail } from "@/lib/board-admin";

const db = prisma as unknown as {
  user: {
    findMany: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  boardMember: {
    findUnique: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
};

beforeEach(() => {
  db.user.findMany.mockReset();
  db.user.findUnique.mockReset();
  db.user.update.mockReset();
  db.boardMember.findUnique.mockReset();
  db.boardMember.update.mockReset();

  db.user.findMany.mockResolvedValue([{ id: "u-new", name: "New", email: "member@example.com", role: "member" }]);
  db.user.findUnique.mockResolvedValue({ id: "u-new", name: "New", email: "member@example.com", role: "member" });
  db.user.update.mockResolvedValue({});
  db.boardMember.findUnique.mockResolvedValue({ userId: null });
  db.boardMember.update.mockResolvedValue({});
});

describe("autoLinkByEmail — لا يسرق ربط عضو مرتبط بحساب آخر", () => {
  it("يربط عندما يكون العضو غير مرتبط", async () => {
    const account = await autoLinkByEmail("m1", "member@example.com", "admin");
    expect(account).not.toBeNull();
    expect(db.boardMember.update).toHaveBeenCalledOnce();
    expect(db.boardMember.update.mock.calls[0][0].data.userId).toBe("u-new");
    expect(db.boardMember.update.mock.calls[0][0].data.role).toBe("admin");
  });

  it("يرفض الربط إذا كان العضو مرتبطاً مسبقاً (حتى لو طابق البريد)", async () => {
    db.boardMember.findUnique.mockResolvedValue({ userId: "u-owner" });
    const account = await autoLinkByEmail("m1", "member@example.com", "admin");
    expect(account).toBeNull();
    expect(db.boardMember.update).not.toHaveBeenCalled();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("يرفض عندما لا يوجد حساب بالبريد", async () => {
    db.user.findMany.mockResolvedValue([]);
    const account = await autoLinkByEmail("m1", "nobody@example.com", "member");
    expect(account).toBeNull();
    expect(db.boardMember.update).not.toHaveBeenCalled();
  });

  it("يرفض عندما يكون البريد فارغاً بلا أي استعلام", async () => {
    const account = await autoLinkByEmail("m1", null, "member");
    expect(account).toBeNull();
    expect(db.boardMember.findUnique).not.toHaveBeenCalled();
    expect(db.boardMember.update).not.toHaveBeenCalled();
  });

  it("لا يخفّض دور حساب إداري موجود عند الربط بدور أدنى", async () => {
    db.user.findMany.mockResolvedValue([{ id: "u-new", name: "New", email: "member@example.com", role: "admin" }]);
    db.user.findUnique.mockResolvedValue({ id: "u-new", name: "New", email: "member@example.com", role: "admin" });
    await autoLinkByEmail("m1", "member@example.com", "member");
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

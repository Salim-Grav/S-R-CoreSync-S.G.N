import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireAuthorize } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { getApiMessage } from "@/lib/api-messages";
import {
  defaultCardExpiryDate,
  formatWesternDate,
  generateCardQrToken,
  getEffectiveCardStatus,
  nextSequentialCardNumber,
  normalizeCardMembershipType,
  normalizeCardStatus,
} from "@/lib/membership-cards";

function tReq(_req: Request, key: string) {
  return getApiMessage("ar", key);
}

function serializeCard(row: any, now: Date = new Date()) {
  const effectiveStatus = getEffectiveCardStatus(row, now);
  return {
    id: row.id,
    memberId: row.memberId,
    cardNumber: row.cardNumber,
    qrToken: row.qrToken,
    issueDate: formatWesternDate(row.issueDate),
    expiryDate: formatWesternDate(row.expiryDate),
    membershipType: row.membershipType,
    cardStatus: effectiveStatus,
    rawStatus: row.cardStatus,
    issuedBy: row.issuedBy,
    notes: row.notes,
    member: row.member,
  };
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "membership_cards.view"))) {
    return NextResponse.json({ error: tReq(req, "api.unauthorized") }, { status: session?.user ? 403 : 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const statusFilter = (searchParams.get("status") || "all").trim().toLowerCase();
    const now = new Date();

    const [allCards, eligibleMembers] = await Promise.all([
      prisma.membershipCard.findMany({
        include: {
          member: {
            select: {
              id: true,
              memberNumber: true,
              nameAr: true,
              nameNl: true,
              nlCity: true,
              nlProvincie: true,
              status: true,
              plan: true,
              avatar: true,
            },
          },
        },
        orderBy: [{ cardNumber: "desc" }, { createdAt: "desc" }],
      }),
      prisma.member.findMany({
        where: {
          status: { in: ["accepted", "active"] },
          membershipCard: null,
        },
        select: {
          id: true,
          memberNumber: true,
          nameAr: true,
          nameNl: true,
          nlCity: true,
          nlProvincie: true,
          status: true,
          plan: true,
        },
        orderBy: [{ memberNumber: "asc" }, { createdAt: "desc" }],
        take: 500,
      }),
    ]);

    const serialized = allCards.map((c) => serializeCard(c, now));

    const stats = {
      totalCards: serialized.length,
      activeCards: serialized.filter((c) => c.cardStatus === "active").length,
      suspendedCards: serialized.filter((c) => c.cardStatus === "suspended").length,
      expiredCards: serialized.filter((c) => c.cardStatus === "expired").length,
      approvedWithoutCard: eligibleMembers.length,
    };

    const filtered = serialized.filter((c) => {
      if (statusFilter !== "all" && c.cardStatus !== statusFilter) return false;
      if (!search) return true;
      return (
        c.cardNumber.toLowerCase().includes(search) ||
        c.member.nameAr.toLowerCase().includes(search) ||
        c.member.nameNl.toLowerCase().includes(search) ||
        (c.member.nlCity || "").toLowerCase().includes(search)
      );
    });

    return NextResponse.json(
      { cards: filtered, stats, eligibleMembers },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error("API/admin/membership-cards", "GET error:", err);
    return NextResponse.json({ error: "Failed to load membership cards" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "membership_cards.manage"))) {
    return NextResponse.json({ error: tReq(req, "api.unauthorized") }, { status: session?.user ? 403 : 401 });
  }

  try {
    const body = await req.json();
    const now = new Date();
    const year = now.getUTCFullYear();
    const membershipType = normalizeCardMembershipType(body?.membershipType);
    const parsedExpiry = body?.expiryDate ? new Date(String(body.expiryDate)) : null;
    const expiryDate =
      parsedExpiry && !Number.isNaN(parsedExpiry.getTime())
        ? parsedExpiry
        : defaultCardExpiryDate(now);

    const existingNums = (
      await prisma.membershipCard.findMany({ select: { cardNumber: true } })
    ).map((r) => r.cardNumber);

    if (body?.action === "batch_generate") {
      const targets = await prisma.member.findMany({
        where: {
          status: { in: ["accepted", "active"] },
          membershipCard: null,
        },
        select: { id: true, nameAr: true, membershipExpiresAt: true },
        orderBy: [{ memberNumber: "asc" }, { createdAt: "asc" }],
      });

      if (targets.length === 0) {
        return NextResponse.json({ ok: true, createdCount: 0, cards: [] });
      }

      const created: any[] = [];
      for (const m of targets) {
        const cardNumber = nextSequentialCardNumber(existingNums, year);
        existingNums.push(cardNumber);
        const qrToken = generateCardQrToken(cardNumber, m.id);
        const cardExpiry =
          m.membershipExpiresAt && new Date(m.membershipExpiresAt).getTime() > now.getTime()
            ? new Date(m.membershipExpiresAt)
            : expiryDate;

        const row = await prisma.membershipCard.create({
          data: {
            memberId: m.id,
            cardNumber,
            qrToken,
            issueDate: now,
            expiryDate: cardExpiry,
            membershipType,
            cardStatus: "active",
            issuedBy: session.user.id,
          },
          include: {
            member: {
              select: {
                id: true,
                memberNumber: true,
                nameAr: true,
                nameNl: true,
                nlCity: true,
                nlProvincie: true,
                status: true,
                plan: true,
                avatar: true,
              },
            },
          },
        });
        created.push(serializeCard(row, now));
      }

      await recordAuditLog({
        userId: session.user.id,
        action: "CARD_BATCH_GENERATE",
        targetTable: "membership_cards",
        details: `Batch generated ${created.length} membership cards`,
      });

      return NextResponse.json({ ok: true, createdCount: created.length, cards: created }, { status: 201 });
    }

    const memberId = typeof body?.memberId === "string" ? body.memberId.trim() : "";
    if (!memberId) {
      return NextResponse.json({ error: "Member ID is required" }, { status: 400 });
    }

    const member = await prisma.member.findUnique({
      where: { id: memberId },
      include: { membershipCard: true },
    });
    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }
    if (member.membershipCard) {
      return NextResponse.json(
        { error: "Member already has a membership card", card: serializeCard(member.membershipCard, now) },
        { status: 409 }
      );
    }

    const cardNumber = nextSequentialCardNumber(existingNums, year);
    const qrToken = generateCardQrToken(cardNumber, member.id);

    const card = await prisma.membershipCard.create({
      data: {
        memberId: member.id,
        cardNumber,
        qrToken,
        issueDate: now,
        expiryDate,
        membershipType,
        cardStatus: "active",
        issuedBy: session.user.id,
        notes: typeof body?.notes === "string" ? body.notes.slice(0, 500) : null,
      },
      include: {
        member: {
          select: {
            id: true,
            memberNumber: true,
            nameAr: true,
            nameNl: true,
            nlCity: true,
            nlProvincie: true,
            status: true,
            plan: true,
            avatar: true,
          },
        },
      },
    });

    await recordAuditLog({
      userId: session.user.id,
      action: "CARD_ISSUE",
      targetTable: "membership_cards",
      targetId: card.id,
      details: `Issued ${cardNumber} (${membershipType}) for member ${member.nameAr}`,
    });

    return NextResponse.json({ ok: true, card: serializeCard(card, now) }, { status: 201 });
  } catch (err) {
    logger.error("API/admin/membership-cards", "POST error:", err);
    return NextResponse.json({ error: "Failed to issue membership card" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "membership_cards.manage"))) {
    return NextResponse.json({ error: tReq(req, "api.unauthorized") }, { status: session?.user ? 403 : 401 });
  }

  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "Card ID is required" }, { status: 400 });
    }

    const existing = await prisma.membershipCard.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Membership card not found" }, { status: 404 });
    }

    const now = new Date();
    const updateData: Record<string, any> = {};
    const action = typeof body?.action === "string" ? body.action : "";

    if (action === "renew") {
      const base = existing.expiryDate.getTime() > now.getTime() ? existing.expiryDate : now;
      const years = Math.min(5, Math.max(1, Number(body?.years || 1) || 1));
      const nextExpiry = new Date(base);
      nextExpiry.setUTCFullYear(nextExpiry.getUTCFullYear() + years);
      updateData.expiryDate = nextExpiry;
      updateData.cardStatus = "active";
    } else if (action === "suspend") {
      updateData.cardStatus = "suspended";
    } else if (action === "activate") {
      updateData.cardStatus = "active";
      if (existing.expiryDate.getTime() <= now.getTime()) {
        updateData.expiryDate = defaultCardExpiryDate(now);
      }
    } else if (action === "regenerate_qr") {
      updateData.qrToken = generateCardQrToken(existing.cardNumber, existing.memberId);
    }

    if (body?.cardStatus !== undefined) {
      updateData.cardStatus = normalizeCardStatus(body.cardStatus);
    }
    if (body?.membershipType !== undefined) {
      updateData.membershipType = normalizeCardMembershipType(body.membershipType);
    }
    if (body?.expiryDate !== undefined) {
      const d = new Date(String(body.expiryDate));
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json({ error: "Invalid expiryDate" }, { status: 400 });
      }
      updateData.expiryDate = d;
    }
    if (body?.notes !== undefined) {
      updateData.notes = typeof body.notes === "string" ? body.notes.slice(0, 500) : null;
    }

    const updated = await prisma.membershipCard.update({
      where: { id },
      data: updateData,
      include: {
        member: {
          select: {
            id: true,
            memberNumber: true,
            nameAr: true,
            nameNl: true,
            nlCity: true,
            nlProvincie: true,
            status: true,
            plan: true,
            avatar: true,
          },
        },
      },
    });

    await recordAuditLog({
      userId: session.user.id,
      action: "CARD_UPDATE",
      targetTable: "membership_cards",
      targetId: updated.id,
      details: `Updated ${updated.cardNumber}: ${action || Object.keys(updateData).join(",")}`,
    });

    return NextResponse.json({ ok: true, card: serializeCard(updated, now) });
  } catch (err) {
    logger.error("API/admin/membership-cards", "PATCH error:", err);
    return NextResponse.json({ error: "Failed to update membership card" }, { status: 500 });
  }
}

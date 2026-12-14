import crypto from "crypto";

export const MEMBERSHIP_CARD_TYPES = ["مؤسس", "عادي", "فخري", "شرف"] as const; // i18n-ignore
export type MembershipCardType = (typeof MEMBERSHIP_CARD_TYPES)[number];

export const CARD_STATUSES = ["active", "suspended", "expired"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

const TYPE_ALIASES: Record<string, MembershipCardType> = {
  "مؤسس": "مؤسس", // i18n-ignore
  founder: "مؤسس", // i18n-ignore
  "عادي": "عادي", // i18n-ignore
  regular: "عادي", // i18n-ignore
  standard: "عادي", // i18n-ignore
  normal: "عادي", // i18n-ignore
  "فخري": "فخري", // i18n-ignore
  honorary: "فخري", // i18n-ignore
  "شرف": "شرف", // i18n-ignore
  honor: "شرف", // i18n-ignore
  honorable: "شرف", // i18n-ignore
};

export function normalizeCardMembershipType(input: unknown): MembershipCardType {
  if (typeof input !== "string") return "عادي"; // i18n-ignore
  const trimmed = input.trim();
  return TYPE_ALIASES[trimmed.toLowerCase()] ?? TYPE_ALIASES[trimmed] ?? "عادي"; // i18n-ignore
}

export function normalizeCardStatus(input: unknown): CardStatus {
  if (input === "suspended" || input === "expired" || input === "active") {
    return input;
  }
  return "active";
}

/** Formats sequential card ID: `SGN-2026-00001` using standard Western digits. */
export function formatCardNumber(seq: number, year: number = new Date().getFullYear()): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `SGN-${year}-${String(safeSeq).padStart(5, "0")}`;
}

const CARD_NUMBER_PATTERN = /^SGN-\d{4}-(\d+)$/;

/**
 * Finds the next collision-free sequential card number.
 * الترقيم متسلسل عبر السنوات: يُؤخذ أكبر رقم تسلسلي من جميع البطاقات السابقة
 * (أي سنة كانت) ثم يُضاف 1، ويُصاغ الرقم الجديد بسنة الإصدار الحالية.
 * مثال: آخر بطاقة SGN-2025-00041 ثم SGN-2026-00003 → التالية SGN-2026-00042.
 */
export function nextSequentialCardNumber(
  existingCardNumbers: string[],
  year: number = new Date().getFullYear()
): string {
  const existingSet = new Set(existingCardNumbers.map((c) => c.trim().toUpperCase()));
  let maxSeq = 0;

  for (const raw of existingCardNumbers) {
    const upper = raw.trim().toUpperCase();
    const match = CARD_NUMBER_PATTERN.exec(upper);
    if (!match) continue;
    const parsed = parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }

  let candidateSeq = maxSeq + 1;
  let candidate = formatCardNumber(candidateSeq, year);
  while (existingSet.has(candidate.toUpperCase())) {
    candidateSeq += 1;
    candidate = formatCardNumber(candidateSeq, year);
  }
  return candidate;
}

/** Generates a unique cryptographic verification token for the card QR code. */
export function generateCardQrToken(cardNumber: string, memberId: string): string {
  const entropy = crypto.randomBytes(12).toString("hex").toUpperCase();
  const digest = crypto
    .createHash("sha256")
    .update(`${cardNumber}:${memberId}:${entropy}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `SGNQR-${entropy}-${digest}`;
}

/** Standard Western-digit ISO date string `YYYY-MM-DD`. */
export function formatWesternDate(value: Date | string | null | undefined): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function defaultCardExpiryDate(fromDate: Date = new Date()): Date {
  const d = new Date(fromDate);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d;
}

export function getEffectiveCardStatus(
  card: { cardStatus: string; expiryDate: Date | string },
  now: Date = new Date()
): CardStatus {
  if (card.cardStatus === "suspended") return "suspended";
  if (card.cardStatus === "expired") return "expired";
  const exp = card.expiryDate instanceof Date ? card.expiryDate : new Date(card.expiryDate);
  if (!Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime()) {
    return "expired";
  }
  return "active";
}

export interface PublicCardVerification {
  valid: boolean;
  status: CardStatus;
  cardNumber: string;
  memberName: string;
  memberNameNl: string;
  membershipType: string;
  issueDate: string;
  expiryDate: string;
}

/**
 * Projects ONLY safe public verification attributes for `/verify-card`.
 * Never leaks private member data (email, whatsapp, birthYear, notes, ID documents).
 */
export function toPublicCardVerification(
  card: {
    cardNumber: string;
    cardStatus: string;
    membershipType: string;
    issueDate: Date | string;
    expiryDate: Date | string;
    member: { nameAr: string; nameNl: string; status: string };
  },
  now: Date = new Date()
): PublicCardVerification {
  let effectiveStatus = getEffectiveCardStatus(card, now);
  const memberApproved = card.member.status === "accepted" || card.member.status === "active";
  if (!memberApproved && effectiveStatus === "active") {
    effectiveStatus = "suspended";
  }

  return {
    valid: effectiveStatus === "active",
    status: effectiveStatus,
    cardNumber: card.cardNumber,
    memberName: card.member.nameAr,
    memberNameNl: card.member.nameNl,
    membershipType: card.membershipType,
    issueDate: formatWesternDate(card.issueDate),
    expiryDate: formatWesternDate(card.expiryDate),
  };
}

/** Extracts card lookup code whether user pastes raw card number, token, or full verify URL. */
export function extractVerificationCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const qCode = url.searchParams.get("code") || url.searchParams.get("token") || url.searchParams.get("id");
      if (qCode) return qCode.trim().replace(/^#/, "");
    } catch {
      // fall through
    }
  }

  return trimmed.replace(/^#/, "");
}

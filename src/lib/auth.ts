import { PrismaAdapter } from "@next-auth/prisma-adapter";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import FacebookProvider from "next-auth/providers/facebook";
import AzureADProvider from "next-auth/providers/azure-ad";
import AppleProvider from "next-auth/providers/apple";
import { prisma } from "./db";
import { autoLinkByEmail } from "./board-admin";
import { DEFAULT_SUB_ROLE_TITLE } from "./org-rbac";
import { allowUnverifiedAutoLink, shouldAutoLink, sourceEmailTrust } from "./email-trust";
import { logger } from "@/lib/logger";
import bcrypt from "bcryptjs";

// Rate limiting helper
const loginAttempts = new Map<string, { count: number; resetTime: number }>();
const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION = 15 * 60 * 1000; // 15 minutes

/**
 * مع جلسات JWT لا يقوم NextAuth بتحديث جدول Account عند كل دخول OAuth
 * (يرجع مبكراً عندما يكون الحساب مرتبطاً أصلاً). نخزّن توكن فيسبوك الطازج
 * صراحةً لاستخدامه في استخراج توكن الصفحة الدائم لمزامنة المنشورات.
 */
async function persistFacebookToken(account: any, email?: string | null) {
  if (account?.provider !== "facebook" || !account?.access_token || !email) return;
  try {
    const dbUser = await prisma.user.findUnique({
      where: { email: String(email).toLowerCase() },
      select: { id: true },
    });
    if (!dbUser) return;

    const providerAccountId = String(account.providerAccountId);
    const data = {
      access_token: account.access_token,
      refresh_token: account.refresh_token ?? null,
      expires_at: typeof account.expires_at === "number" ? account.expires_at : null,
      token_type: account.token_type ?? null,
      scope: account.scope ?? null,
      id_token: account.id_token ?? null,
    };

    await prisma.account.upsert({
      where: { provider_providerAccountId: { provider: "facebook", providerAccountId } },
      create: {
        userId: dbUser.id,
        type: account.type ?? "oauth",
        provider: "facebook",
        providerAccountId,
        ...data,
      },
      update: data,
    });
    logger.info("Auth", `facebook token refreshed (user=${dbUser.id}, scopes=${data.scope ?? "(none)"})`);
  } catch (error) {
    logger.error("Auth", "facebook token persist error:", error);
  }
}

const isRateLimited = (identifier: string): boolean => {
  const key = identifier.trim().toLowerCase();
  const attempt = loginAttempts.get(key);
  if (!attempt) return false;

  if (Date.now() > attempt.resetTime) {
    loginAttempts.delete(key);
    return false;
  }

  return attempt.count >= MAX_ATTEMPTS;
};

const recordLoginAttempt = (identifier: string) => {
  const key = identifier.trim().toLowerCase();
  const now = Date.now();
  if (loginAttempts.size > 500) {
    for (const [k, v] of loginAttempts) {
      if (now > v.resetTime) loginAttempts.delete(k);
    }
  }
  const attempt = loginAttempts.get(key);
  if (!attempt || now > attempt.resetTime) {
    loginAttempts.set(key, {
      count: 1,
      resetTime: now + LOCKOUT_DURATION,
    });
  } else {
    attempt.count++;
  }
};

// 🔐 لا يوجد سرّ افتراضي مكتوب في الكود.
// كان هنا سرّ ثابت منشور في المستودع العام — أي قارئ للكود يستطيع تزوير
// توكن جلسة NextAuth لأي مستخدم (بما فيهم المشرف) إذا لم يُضبط NEXTAUTH_SECRET.
// في الإنتاج: يجب ضبط NEXTAUTH_SECRET وإلا يفشل التطبيق صراحةً.
// في التطوير: يُشتق سرّ عشوائي لكل عملية تشغيل (تنتهي الجلسات عند إعادة التشغيل).
const DEV_AUTH_SECRET = `dev-${Math.random().toString(36).slice(2)}-${Date.now()}`;

function resolveAuthSecret(): string {
  const fromEnv = process.env.NEXTAUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;

  // لا سرّ عام أبداً. في الإنتاج نُسجّل خطأً صريحاً ونستخدم سرّاً عشوائياً
  // لهذه العملية فقط (الجلسات تنتهي عند إعادة التشغيل) بدل كسر النشر كاملاً.
  if (process.env.NODE_ENV === "production") {
    logger.error(
      "Auth",
      "CRITICAL: NEXTAUTH_SECRET is missing. Set it in Vercel → Settings → Environment Variables."
    );
  } else {
    logger.warn("Auth", "NEXTAUTH_SECRET is missing — using an ephemeral development secret.");
  }
  return DEV_AUTH_SECRET;
}

export const authOptions = {
  adapter: PrismaAdapter(prisma),
  secret: resolveAuthSecret(),
  session: { strategy: "jwt" },
  trustHost: true,
  pages: {
    signIn: "/login",
    newUser: "/dashboard/v2",
    error: "/login",
  },
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID ? [GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // جوجل يوثّق البريد، ونحتاج ربط حساب العضو عند تغيّر Google sub
      // (كما حدث مع itools.tr@gmail.com) بدل ظهور OAuthAccountNotLinked.
      allowDangerousEmailAccountLinking: true,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
        },
      },
    })] : []),

    ...(process.env.FACEBOOK_CLIENT_ID ? [FacebookProvider({
      clientId: process.env.FACEBOOK_CLIENT_ID!,
      clientSecret: process.env.FACEBOOK_CLIENT_SECRET!,
      allowDangerousEmailAccountLinking: false,
      authorization: {
        params: { scope: "email public_profile" },
      },
      userinfo: {
        url: "https://graph.facebook.com/v19.0/me?fields=id,name,email,picture",
      },
    })] : []),

    ...(process.env.AZURE_AD_CLIENT_ID ? [AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID!,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET!,
      tenantId: process.env.AZURE_AD_TENANT_ID || "common",
      allowDangerousEmailAccountLinking: false,
    })] : []),

    ...(process.env.APPLE_ID ? [AppleProvider({
      clientId: process.env.APPLE_ID!,
      clientSecret: process.env.APPLE_SECRET!,
      allowDangerousEmailAccountLinking: false,
    })] : []),

    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials: Record<string, string> | undefined) {
        if (!credentials?.email || !credentials?.password) return null;

        // 🔐 لا توجد أي بيانات دخول ثابتة في الكود.
        // (كان هنا «Master Admin» ببريد/كلمة سر منشورة في المستودع، وهو باب خلفي
        //  يمنح صلاحية admin لأي شخص يقرأ الكود — أُزيل نهائياً.)
        // حساب الإدارة يُنشأ من متغيّرات البيئة عبر prisma/seed أو يدوياً بكلمة سر مشفّرة.

        // Check rate limiting for other credentials
        const normalizedEmail = credentials.email.trim().toLowerCase();
        if (isRateLimited(normalizedEmail)) {
          logger.warn("Auth", `Rate limit exceeded for ${normalizedEmail}`);
          return null;
        }

        try {
          const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
          });

          if (!user || !user.password) {
            recordLoginAttempt(normalizedEmail);
            return null;
          }

          if (user.status === "suspended" || user.status === "pending") {
            logger.warn("Auth", `Blocked login for ${user.status} account: ${normalizedEmail}`);
            return null;
          }

          const valid = await bcrypt.compare(credentials.password, user.password);
          if (!valid) {
            recordLoginAttempt(normalizedEmail);
            return null;
          }

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            roleLevel: user.roleLevel,
            departmentId: user.departmentId,
            subRoleTitle: user.subRoleTitle,
            isSystemOwner: user.isSystemOwner,
            status: user.status,
            image: user.image,
          };
        } catch (err) {
          logger.error("Auth", "Database authorize error:", err);
          recordLoginAttempt(normalizedEmail);
          return null;
        }
      },
    }),
  ],

  callbacks: {
    async signIn({ user, account, profile }: any) {
      if (
        account?.provider === "google" ||
        account?.provider === "facebook" ||
        account?.provider === "azure-ad" ||
        account?.provider === "apple"
      ) {
        const normalizedEmail = user?.email ? String(user.email).trim().toLowerCase() : "";
        if (!normalizedEmail) return false;

        try {
          const existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            include: {
              accounts: {
                where: { provider: account.provider },
                select: { providerAccountId: true },
              },
            },
          });

          if (account.provider === "google" && existingUser) {
            // Prevent pre-hijacking: do not silently link Google onto an unverified password account.
            if (profile?.email_verified === false) return false;
            const hasProviderLink = existingUser.accounts.length > 0;
            if (!hasProviderLink && existingUser.password && !existingUser.emailVerified) {
              logger.warn("Auth", `Blocked unverified account linking for ${normalizedEmail}`);
              return false;
            }
          }

          if (existingUser) {
            if (!existingUser.image && user.image) {
              await prisma.user.update({
                where: { id: existingUser.id },
                data: { image: user.image },
              });
            }
            // تسجيل وقت آخر دخول للمستخدم عبر OAuth
            await prisma.user.update({
              where: { id: existingUser.id },
              data: { lastLoginAt: new Date() },
            }).catch(() => { });
          }
        } catch (error) {
          logger.error("Auth", "signIn callback error:", error);
          return false;
        }
      }
      // نخزّن توكن فيسبوك الطازج قبل إصدار جلسة JWT، لأن NextAuth لا يحدّث
      // Account تلقائياً في وضع jwt عندما يكون الحساب مرتبطاً مسبقاً.
      await persistFacebookToken(account, user?.email);
      return true;
    },

    async jwt({ token, user, account, profile }: any) {
      if (user) {
        token.id = user.id;
        let role = (user as any).role || "member";

        // ربط تلقائي: نبحث عن عضو المجلس إمّا ببريد الدخول أو بحسابه المرتبط.
        // المطابقة بـ userId مهمة لأن بريد Google قد يختلف عن البريد المسجّل
        // للعضو (حساب أساسي + اسم مستعار)، وهو ما كان يسبب فقدان صلاحية admin.
        //
        // 🔐 لكن الربط يمنح الدور (حتى admin) — فلا يجوز أن يعتمد على بريد
        // لم يُثبت المزوّد ملكيته. نحسب درجة الثقة من تصريح المزوّد، ونرفض
        // الربط إن لم يكن البريد موثّقاً (مثلاً دخول بكلمة سر بعد تسجيل ببريد
        // عضو مجلس). المخرج الطارئ: AUTOLINK_ALLOW_UNVERIFIED=1.
        try {
          const email = user.email ? String(user.email).toLowerCase() : null;
          const boardMember = await (prisma as any).boardMember.findFirst({
            where: email
              ? { OR: [{ email }, { userId: user.id }] }
              : { userId: user.id },
          });
          if (boardMember) {
            const alreadyLinked = boardMember.userId === user.id;
            const trust = sourceEmailTrust({ provider: account?.provider, profile });
            const allowed = shouldAutoLink({ trust, allowUnverified: allowUnverifiedAutoLink() });

            if (!boardMember.userId) {
              if (allowed) {
                await autoLinkByEmail(boardMember.id, email, boardMember.role);
              } else {
                logger.warn(
                  "Auth",
                  `board auto-link blocked: member=${boardMember.id} provider=${account?.provider ?? "unknown"} trust=${trust}`
                );
              }
            } else if (!alreadyLinked) {
              // العضو مرتبط بحساب آخر: لا نقل للربط بالبريد (قد يكون بريداً لم يُثبت).
              logger.warn(
                "Auth",
                `board auto-link skipped: member=${boardMember.id} already linked to another account`
              );
            }
            const linked = await prisma.user.findUnique({
              where: { id: user.id },
              select: {
                role: true,
                roleLevel: true,
                departmentId: true,
                subRoleTitle: true,
                isSystemOwner: true,
                status: true,
                membershipType: true,
                freeUsesCount: true,
                membershipExpiresAt: true,
                permissions: true,
              },
            });
            role = linked?.role || role;
          }
        } catch (error) {
          logger.error("Auth", "board auto-link error:", error);
        }

        token.role = role;
        token.image = user.image;
        token.emailTrust = sourceEmailTrust({ provider: account?.provider, profile });
      }
      if (token.id) {
        try {
          const fresh = await prisma.user.findUnique({
            where: { id: String(token.id) },
            select: {
              role: true,
              roleLevel: true,
              departmentId: true,
              subRoleTitle: true,
              isSystemOwner: true,
              status: true,
              membershipType: true,
              freeUsesCount: true,
              membershipExpiresAt: true,
              permissions: {
                select: {
                  canManageDepartmentMembers: true,
                  canCreateWorkPlans: true,
                  canAssignTasks: true,
                  canWriteContent: true,
                  canApprovePublish: true,
                  canViewReports: true,
                  canManageMembershipCards: true,
                },
              },
            },
          });
          if (fresh) {
            token.role = fresh.role;
            token.roleLevel = fresh.roleLevel;
            token.departmentId = fresh.departmentId;
            token.subRoleTitle = fresh.subRoleTitle;
            token.isSystemOwner = fresh.isSystemOwner;
            token.status = fresh.status;
            token.membershipType = fresh.membershipType;
            token.freeUsesCount = fresh.freeUsesCount;
            token.membershipExpiresAt = fresh.membershipExpiresAt ? fresh.membershipExpiresAt.toISOString() : null;
            token.permissions = fresh.permissions ?? null;
          }
        } catch {
          // نحتفظ ببيانات التوكن الحالية عند انقطاع عارض
        }
      }
      if (account) {
        token.provider = account.provider;
      }
      return token;
    },

    async session({ session, token }: any) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
        (session.user as any).roleLevel = token.roleLevel ?? 3;
        (session.user as any).departmentId = token.departmentId ?? null;
        (session.user as any).subRoleTitle = token.subRoleTitle ?? DEFAULT_SUB_ROLE_TITLE;
        (session.user as any).isSystemOwner = Boolean(token.isSystemOwner);
        (session.user as any).status = token.status ?? "active";
        (session.user as any).membershipType = token.membershipType ?? "free_trial";
        (session.user as any).freeUsesCount = token.freeUsesCount ?? 0;
        (session.user as any).membershipExpiresAt = token.membershipExpiresAt ?? null;
        (session.user as any).permissions = token.permissions ?? null;
        (session.user as any).provider = token.provider;
        if (token.image && !session.user.image) {
          session.user.image = token.image as string;
        }
      }
      return session;
    },
  },
};

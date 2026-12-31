"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "@/i18n/routing";
import { isAdmin } from "@/lib/auth-helpers";

/**
 * غلاف حماية مركزي لجميع صفحات /dashboard/v2/*
 * يطبق فحص RBAC موحد باستخدام isAdmin(session.user.role, session.user.roleLevel)
 * ويوجه غير المصرح لهم إلى /profile
 */
export default function DashboardV2Layout({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const router = useRouter();

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated") {
            router.replace("/login");
            return;
        }
        if (!session?.user || !isAdmin(session.user.role, session.user.roleLevel)) {
            router.replace("/profile");
            return;
        }
    }, [status, session, router]);

    if (status === "loading" || !session) {
        return (
            <div className="min-h-screen bg-[#f6f7f4] dark:bg-[#07110b] flex items-center justify-center">
                <div className="animate-spin w-9 h-9 border-4 border-[#c8a84e] border-t-[#1a5632] rounded-full" />
            </div>
        );
    }

    if (!isAdmin(session.user.role, session.user.roleLevel)) {
        return null;
    }

    return <div className="min-h-screen bg-[#f6f7f4] dark:bg-[#07110b] transition-colors">{children}</div>;
}

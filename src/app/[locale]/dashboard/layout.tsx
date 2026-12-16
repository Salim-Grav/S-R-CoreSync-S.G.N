"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "@/i18n/routing";

/**
 * لوحة التحكم القديمة حُذفت. هذا الغلاف أصبح حارس دخول فقط لمسارات /dashboard/v2،
 * ولا يفرض دور admin لأن الصلاحيات التفصيلية تُفحص داخل كل صفحة وAPI.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
  }, [status, router]);

  if (status === "loading" || !session) {
    return (
      <div className="min-h-screen bg-[#f6f7f4] flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-[#1a5632] border-t-transparent rounded-full" />
      </div>
    );
  }

  return <div className="min-h-screen bg-[#f6f7f4]">{children}</div>;
}

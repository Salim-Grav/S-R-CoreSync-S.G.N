"use client";

import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";

interface Conversation {
  member: { id: string; nameAr: string; nameNl: string; avatar: string | null };
  lastMessage: string | null;
  unreadCount: number;
  lastMessageAt: string | null;
}

/**
 * زر «الرسائل» مع شارة عدد الرسائل غير المقروءة.
 * يعتمد على /api/chat/conversations الذي يحسب unreadCount لكل محادثة.
 */
export function MessagesButton() {
  const t = useTranslations("chat");
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const res = await fetch("/api/chat/conversations", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const list: Conversation[] = Array.isArray(data?.conversations) ? data.conversations : [];
        const total = list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        if (active) setUnread(total);
      } catch {
        // تجاهل — الزر يعمل بدون شارة
      }
    };

    load();
    // تحديث دوري خفيف حتى تظهر الرسائل الجديدة دون إعادة تحميل
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <Link
      href="/messages"
      className="relative p-2 hover:bg-muted rounded-xl transition-colors cursor-pointer flex items-center justify-center"
      aria-label={t("title")}
      title={t("title")}
    >
      <MessageSquare className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
      {unread > 0 && (
        <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

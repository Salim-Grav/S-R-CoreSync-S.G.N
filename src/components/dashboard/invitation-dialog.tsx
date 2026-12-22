"use client";

import { useState, useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
    Mail,
    Phone,
    Send,
    Copy,
    Link,
    MessageCircle,
    Users,
    AlertCircle,
    CheckCircle,
} from "lucide-react";
import { V2Dialog, V2Field, v2InputClass } from "@/components/dashboard/v2-form";

type InvitationType = "membership" | "board" | "membership_activation";

type InvitationDialogProps = {
    open: boolean;
    onClose: () => void;
    onSent?: (details: any) => void;
};

const INVITATION_TYPES: InvitationType[] = ["membership", "board", "membership_activation"];

export function InvitationDialog({ open, onClose, onSent }: InvitationDialogProps) {
    const t = useTranslations("dashboardV2.pages.members");
    const locale = useLocale();

    const [form, setForm] = useState({
        name: "",
        phone: "",
        email: "",
        telegram: "",
        type: "membership" as InvitationType,
        link: "",
    });
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState("");

    const handleChange = useCallback(
        (key: string, value: string) => {
            setForm((prev) => ({ ...prev, [key]: value }));
            setError("");
        },
        []
    );

    const handleSend = useCallback(
        async (channel: "email" | "whatsapp" | "telegram" | "copy") => {
            if (!form.name) {
                setError(t("nameRequired") || "الاسم مطلوب");
                return;
            }

            setBusy(true);
            setError("");

            try {
                const res = await fetch("/api/invitations", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ...form, locale }),
                });

                if (!res.ok) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.error || "فشل الإرسال");
                }

                const data = await res.json();

                if (channel === "email" && data.data?.mailtoUrl) {
                    window.location.href = data.data.mailtoUrl;
                } else if (channel === "whatsapp" && data.data?.whatsappUrl) {
                    window.open(data.data.whatsappUrl, "_blank");
                } else if (channel === "telegram" && data.data?.telegramUrl) {
                    window.open(data.data.telegramUrl, "_blank");
                } else if (channel === "copy") {
                    await navigator.clipboard.writeText(data.data.body);
                }

                setSent(true);
                onSent?.(data.data);
            } catch (err: any) {
                setError(err.message || "حدث خطأ أثناء الإرسال");
            } finally {
                setBusy(false);
            }
        },
        [form, locale, t, onSent]
    );

    const reset = () => {
        setForm({ name: "", phone: "", email: "", telegram: "", type: "membership", link: "" });
        setSent(false);
        setError("");
    };

    const typeLabels: Record<InvitationType, string> = {
        membership: t("inviteTypeMembership") || "دعوة انتساب للجالية",
        board: t("inviteTypeBoard") || "دعوة لمجلس الإدارة",
        membership_activation: t("inviteTypeActivation") || "تفعيل العضوية والترحيب",
    };

    if (!open) return null;

    return (
        <V2Dialog
            title={t("inviteTitle") || "دعوة وتواصل سريع"}
            closeLabel={t("close") || "إغلاق"}
            onClose={onClose}
        >
            {sent ? (
                <div className="text-center py-4">
                    <CheckCircle size={32} className="text-[#1a5632] mx-auto mb-3" />
                    <h3 className="text-sm font-black text-[#123b24]">{t("inviteSent") || "تم إرسال الدعوة"}</h3>
                    <p className="mt-1 text-[11px] text-[#8a958b]">
                        {t("inviteSentNote") || "تم تسجيل الدعوة في سجل الرقابة ويمكنك الآن إرسالها عبر القناة المفضلة."}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                            onClick={() => handleSend("email")}
                            disabled={!form.email || busy}
                            className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-1.5 text-xs font-black text-[#1a5632] hover:bg-[#f5ecd6] disabled:opacity-50"
                        >
                            <Mail size={14} className="mr-1" /> {t("sendEmail") || "بريد إلكتروني"}
                        </button>
                        <button
                            onClick={() => handleSend("whatsapp")}
                            disabled={!form.phone || busy}
                            className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-1.5 text-xs font-black text-[#1a5632] hover:bg-[#f5ecd6] disabled:opacity-50"
                        >
                            <Phone size={14} className="mr-1" /> {t("sendWhatsApp") || "واتساب"}
                        </button>
                        <button
                            onClick={() => handleSend("telegram")}
                            disabled={!form.telegram || busy}
                            className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-1.5 text-xs font-black text-[#1a5632] hover:bg-[#f5ecd6] disabled:opacity-50"
                        >
                            <MessageCircle size={14} className="mr-1" /> {t("sendTelegram") || "تيليغرام"}
                        </button>
                        <button
                            onClick={() => handleSend("copy")}
                            disabled={busy}
                            className="rounded-xl border border-[#e6ddc9] bg-white px-3 py-1.5 text-xs font-black text-[#1a5632] hover:bg-[#f5ecd6] disabled:opacity-50"
                        >
                            <Copy size={14} className="mr-1" /> {t("copyMessage") || "نسخ الرسالة"}
                        </button>
                    </div>
                    <button
                        onClick={reset}
                        className="mt-4 rounded-xl border border-[#e6ddc9] px-4 py-2 text-xs font-black text-[#6f7a70] hover:bg-[#f5ecd6]"
                    >
                        {t("sendAnother") || "إرسال دعوة أخرى"}
                    </button>
                </div>
            ) : (
                <>
                    {error && (
                        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700">
                            {error}
                        </div>
                    )}
                    <V2Field label={t("nameLabel") || "الاسم الكامل"}>
                        <input
                            type="text"
                            value={form.name}
                            onChange={(e) => handleChange("name", e.target.value)}
                            className={v2InputClass}
                            placeholder={t("placeholderName") || "أدخل الاسم الكامل"}
                        />
                    </V2Field>
                    <V2Field label={t("phoneLabel") || "رقم الهاتف (مع رمز الدولة)"}>
                        <input
                            type="tel"
                            value={form.phone}
                            onChange={(e) => handleChange("phone", e.target.value)}
                            className={v2InputClass}
                            placeholder="+31 6 12345678"
                        />
                    </V2Field>
                    <V2Field label={t("emailLabel") || "البريد الإلكتروني"}>
                        <input
                            type="email"
                            value={form.email}
                            onChange={(e) => handleChange("email", e.target.value)}
                            className={v2InputClass}
                            placeholder="example@email.com"
                        />
                    </V2Field>
                    <V2Field label={t("telegramLabel") || "معرّف تيليغرام (اختياري)"}>
                        <input
                            type="text"
                            value={form.telegram}
                            onChange={(e) => handleChange("telegram", e.target.value)}
                            className={v2InputClass}
                            placeholder="@username"
                        />
                    </V2Field>
                    <V2Field label={t("inviteTypeLabel") || "نوع الدعوة"}>
                        <select
                            value={form.type}
                            onChange={(e) => handleChange("type", e.target.value as InvitationType)}
                            className={v2InputClass}
                        >
                            {INVITATION_TYPES.map((type) => (
                                <option key={type} value={type}>
                                    {typeLabels[type]}
                                </option>
                            ))}
                        </select>
                    </V2Field>
                    <V2Field label={t("registrationLinkLabel") || "رابط التسجيل/العضوية"}>
                        <input
                            type="url"
                            value={form.link}
                            onChange={(e) => handleChange("link", e.target.value)}
                            className={v2InputClass}
                            placeholder="https://sgn-drab.vercel.app/ar/join"
                        />
                    </V2Field>
                    <div className="mt-6 flex items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl border border-[#e6ddc9] px-4 py-2 text-xs font-black text-[#6f7a70] hover:bg-[#f5ecd6]"
                        >
                            {t("cancel") || "إلغاء"}
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSend("copy")}
                            disabled={busy}
                            className="rounded-xl border border-[#1a5632] bg-[#1a5632] px-4 py-2 text-xs font-black text-white hover:bg-[#123b24] disabled:opacity-50"
                        >
                            <Send size={16} className="mr-1.5" />
                            {busy ? t("sending") || "جارٍ الإرسال..." : t("prepareMessage") || "تحضير الرسالة"}
                        </button>
                    </div>
                </>
            )}
        </V2Dialog>
    );
}

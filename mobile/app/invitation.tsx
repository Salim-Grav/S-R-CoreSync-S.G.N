import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Platform, Linking, Alert } from "react-native";
import { useEffect, useState, useCallback } from "react";
import { Stack } from "expo-router";
import { COLORS } from "../constants/colors";
import { apiFetch } from "../lib/api";
import { useI18n } from "../lib/i18n-context";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";

type InvitationType = "membership" | "board" | "membership_activation";

export default function InvitationScreen() {
    const { t, isRTL, locale } = useI18n();
    const insets = useSafeAreaInsets();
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

    const handleChange = useCallback((key: string, value: string) => {
        setForm((prev) => ({ ...prev, [key]: value }));
        setError("");
    }, []);

    const handleSend = useCallback(async (channel: "email" | "whatsapp" | "telegram" | "copy") => {
        if (!form.name) {
            setError("الاسم مطلوب");
            return;
        }

        setBusy(true);
        setError("");

        try {
            const res = await apiFetch("/api/invitations", {
                method: "POST",
                body: JSON.stringify({ ...form, locale }),
            });

            if (channel === "email" && res.data?.mailtoUrl) {
                Linking.openURL(res.data.mailtoUrl);
            } else if (channel === "whatsapp" && res.data?.whatsappUrl) {
                Linking.openURL(res.data.whatsappUrl);
            } else if (channel === "telegram" && res.data?.telegramUrl) {
                Linking.openURL(res.data.telegramUrl);
            } else if (channel === "copy" && res.data?.body) {
                if (Platform.OS === "web") {
                    await navigator.clipboard.writeText(res.data.body);
                } else {
                    // expo-clipboard would be needed here; fallback to alert
                    Alert.alert("تم النسخ", res.data.body);
                }
            }

            setSent(true);
        } catch (err: any) {
            setError(err.message || "حدث خطأ أثناء الإرسال");
        } finally {
            setBusy(false);
        }
    }, [form, locale]);

    const INVITATION_TYPES: InvitationType[] = ["membership", "board", "membership_activation"];

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background, paddingBottom: insets.bottom }}>
            <ScrollView contentContainerStyle={{ padding: 16 }}>
                <View style={{ marginBottom: 20 }}>
                    <Text style={{ fontSize: 20, fontWeight: "bold", color: COLORS.text, marginBottom: 8 }}>
                        {t("dashboardV2.pages.members.invitations.inviteTitle")}
                    </Text>
                    <Text style={{ fontSize: 14, color: COLORS.textSecondary }}>
                        {t("dashboardV2.pages.members.invitations.inviteNote")}
                    </Text>
                </View>

                {error && (
                    <View style={{ backgroundColor: "#fdecea", borderRadius: 8, padding: 12, marginBottom: 16 }}>
                        <Text style={{ color: "#b91c1c", fontSize: 13 }}>{error}</Text>
                    </View>
                )}

                <View style={{ marginBottom: 16 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                        {t("dashboardV2.pages.members.invitations.fields.name")}
                    </Text>
                    <TextInput
                        value={form.name}
                        onChangeText={(v) => handleChange("name", v)}
                        placeholder={t("dashboardV2.pages.members.invitations.fields.namePlaceholder")}
                        style={{
                            backgroundColor: COLORS.card,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: 8,
                            padding: 12,
                            color: COLORS.text,
                            fontSize: 14,
                        }}
                    />
                </View>

                <View style={{ marginBottom: 16 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                        {t("dashboardV2.pages.members.invitations.fields.phone")}
                    </Text>
                    <TextInput
                        value={form.phone}
                        onChangeText={(v) => handleChange("phone", v)}
                        placeholder={t("dashboardV2.pages.members.invitations.fields.phonePlaceholder")}
                        keyboardType="phone-pad"
                        style={{
                            backgroundColor: COLORS.card,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: 8,
                            padding: 12,
                            color: COLORS.text,
                            fontSize: 14,
                        }}
                    />
                </View>

                <View style={{ marginBottom: 16 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                        {t("dashboardV2.pages.members.invitations.fields.email")}
                    </Text>
                    <TextInput
                        value={form.email}
                        onChangeText={(v) => handleChange("email", v)}
                        placeholder={t("dashboardV2.pages.members.invitations.fields.emailPlaceholder")}
                        keyboardType="email-address"
                        style={{
                            backgroundColor: COLORS.card,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: 8,
                            padding: 12,
                            color: COLORS.text,
                            fontSize: 14,
                        }}
                    />
                </View>

                <View style={{ marginBottom: 16 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                        {t("dashboardV2.pages.members.invitations.fields.telegram")}
                    </Text>
                    <TextInput
                        value={form.telegram}
                        onChangeText={(v) => handleChange("telegram", v)}
                        placeholder="@username"
                        style={{
                            backgroundColor: COLORS.card,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: 8,
                            padding: 12,
                            color: COLORS.text,
                            fontSize: 14,
                        }}
                    />
                </View>

                <View style={{ marginBottom: 16 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                        {t("dashboardV2.pages.members.invitations.fields.type")}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        {INVITATION_TYPES.map((type) => (
                            <TouchableOpacity
                                key={type}
                                onPress={() => setForm({ ...form, type })}
                                style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 6,
                                    backgroundColor: form.type === type ? COLORS.primary : "#f3f4f6",
                                    borderRadius: 20,
                                    paddingHorizontal: 12,
                                    paddingVertical: 6,
                                    borderWidth: 1,
                                    borderColor: form.type === type ? COLORS.primary : COLORS.border,
                                }}
                            >
                                <Text style={{ color: form.type === type ? "#fff" : COLORS.text, fontSize: 12, fontWeight: "600" }}>
                                    {type}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                <View style={{ marginBottom: 20 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                        {t("dashboardV2.pages.members.invitations.fields.link")}
                    </Text>
                    <TextInput
                        value={form.link}
                        onChangeText={(v) => handleChange("link", v)}
                        placeholder="https://..."
                        style={{
                            backgroundColor: COLORS.card,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: 8,
                            padding: 12,
                            color: COLORS.text,
                            fontSize: 14,
                        }}
                    />
                </View>

                <View style={{ gap: 10 }}>
                    <TouchableOpacity
                        onPress={() => handleSend("email")}
                        disabled={busy}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            backgroundColor: COLORS.primary,
                            borderRadius: 8,
                            paddingVertical: 12,
                            opacity: busy ? 0.6 : 1,
                        }}
                    >
                        <Text style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                            {busy ? "جاري الإرسال..." : t("dashboardV2.pages.members.invitations.channels.email")}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => handleSend("whatsapp")}
                        disabled={busy}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            backgroundColor: "#25D366",
                            borderRadius: 8,
                            paddingVertical: 12,
                            opacity: busy ? 0.6 : 1,
                        }}
                    >
                        <Text style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                            {busy ? "جاري الإرسال..." : t("dashboardV2.pages.members.invitations.channels.whatsapp")}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => handleSend("telegram")}
                        disabled={busy}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            backgroundColor: "#0088cc",
                            borderRadius: 8,
                            paddingVertical: 12,
                            opacity: busy ? 0.6 : 1,
                        }}
                    >
                        <Text style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                            {busy ? "جاري الإرسال..." : t("dashboardV2.pages.members.invitations.channels.telegram")}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => handleSend("copy")}
                        disabled={busy}
                        style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            backgroundColor: "#f3f4f6",
                            borderRadius: 8,
                            paddingVertical: 12,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            opacity: busy ? 0.6 : 1,
                        }}
                    >
                        <Text style={{ color: COLORS.text, fontWeight: "600", fontSize: 14 }}>
                            {busy ? "جاري النسخ..." : t("dashboardV2.pages.members.invitations.channels.copy")}
                        </Text>
                    </TouchableOpacity>
                </View>

                {sent && (
                    <View style={{ marginTop: 20, backgroundColor: "#d1fae5", borderRadius: 8, padding: 12 }}>
                        <Text style={{ color: "#065f46", fontSize: 13, fontWeight: "600" }}>
                            تم الإرسال بنجاح
                        </Text>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, TextInput } from "react-native";
import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { COLORS } from "../constants/colors";
import { apiFetch } from "../lib/api";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../lib/i18n-context";

export default function VolunteerDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { t, isRTL } = useI18n();

    const [volunteer, setVolunteer] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [notes, setNotes] = useState("");

    useEffect(() => {
        if (id) {
            fetchVolunteerDetail();
        }
    }, [id]);

    async function fetchVolunteerDetail() {
        try {
            setLoading(true);
            const res = await apiFetch(`/api/volunteers/${id}`);
            setVolunteer(res);
            setNotes(res?.notes || "");
        } catch (e: any) {
            Alert.alert(t("common.error"), e.message || "خطأ في تحميل بيانات المتطوع");
        } finally {
            setLoading(false);
        }
    }

    async function updateStatus(newStatus: string) {
        try {
            setUpdating(true);
            await apiFetch(`/api/volunteers/${id}`, {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus, notes }),
            });
            Alert.alert(t("common.success"), "تم تحديث حالة المتطوع بنجاح");
            fetchVolunteerDetail();
        } catch (e: any) {
            Alert.alert(t("common.error"), e.message || t("common.failed"));
        } finally {
            setUpdating(false);
        }
    }

    if (loading) {
        return (
            <View style={{ flex: 1, backgroundColor: COLORS.background, justifyContent: "center", alignItems: "center" }}>
                <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
        );
    }

    if (!volunteer) {
        return (
            <View style={{ flex: 1, backgroundColor: COLORS.background, justifyContent: "center", alignItems: "center", padding: 24 }}>
                <Ionicons name="alert-circle-outline" size={48} color={COLORS.textSecondary} />
                <Text style={{ color: COLORS.text, fontSize: 16, marginTop: 12, textAlign: "center" }}>
                    لم يتم العثور على طلب المتطوع
                </Text>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={{ marginTop: 20, backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 }}
                >
                    <Text style={{ color: "#fff", fontWeight: "bold" }}>{t("common.back")}</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16, gap: 16 }}>
            <View style={{ backgroundColor: COLORS.card, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: COLORS.border }}>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 18, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
                        {volunteer.name || "متطوع جديد"}
                    </Text>
                    <View style={{
                        backgroundColor: volunteer.status === "accepted" ? "#d1fae5" : volunteer.status === "rejected" ? "#fee2e2" : "#fef3c7",
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 8
                    }}>
                        <Text style={{
                            fontSize: 12,
                            fontWeight: "bold",
                            color: volunteer.status === "accepted" ? "#065f46" : volunteer.status === "rejected" ? "#991b1b" : "#92400e"
                        }}>
                            {volunteer.status || "pending"}
                        </Text>
                    </View>
                </View>

                <View style={{ gap: 8, marginTop: 8 }}>
                    {volunteer.email && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("volunteer.emailLabel")}:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{volunteer.email}</Text>
                        </View>
                    )}
                    {volunteer.phone && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("volunteer.phoneLabel")}:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{volunteer.phone}</Text>
                        </View>
                    )}
                    {volunteer.skills && (
                        <View style={{ gap: 4, marginTop: 4 }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("volunteer.skillsLabel")}:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{volunteer.skills}</Text>
                        </View>
                    )}
                    {volunteer.message && (
                        <View style={{ gap: 4, marginTop: 4 }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("volunteer.messageLabel")}:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{volunteer.message}</Text>
                        </View>
                    )}
                </View>
            </View>

            <View style={{ backgroundColor: COLORS.card, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: COLORS.border }}>
                <Text style={{ fontSize: 14, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
                    ملاحظات الإدارة
                </Text>
                <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="أضف ملاحظات..."
                    placeholderTextColor={COLORS.textSecondary}
                    multiline
                    numberOfLines={3}
                    style={{
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        borderRadius: 12,
                        padding: 12,
                        color: COLORS.text,
                        textAlign: isRTL ? "right" : "left",
                        minHeight: 80,
                    }}
                />
            </View>

            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 12 }}>
                <TouchableOpacity
                    onPress={() => updateStatus("accepted")}
                    disabled={updating}
                    style={{
                        flex: 1,
                        backgroundColor: "#16a34a",
                        borderRadius: 12,
                        paddingVertical: 14,
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    {updating ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>قبول المتطوع</Text>}
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => updateStatus("rejected")}
                    disabled={updating}
                    style={{
                        flex: 1,
                        backgroundColor: "#dc2626",
                        borderRadius: 12,
                        paddingVertical: 14,
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    {updating ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>رفض الطلب</Text>}
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
}

import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert, TextInput } from "react-native";
import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { COLORS } from "../constants/colors";
import { apiFetch } from "../lib/api";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../lib/i18n-context";

export default function MemberDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { t, isRTL } = useI18n();

    const [member, setMember] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [notes, setNotes] = useState("");

    useEffect(() => {
        if (id) {
            fetchMemberDetail();
        }
    }, [id]);

    async function fetchMemberDetail() {
        try {
            setLoading(true);
            // Fetch member by ID from API
            const res = await apiFetch(`/api/members/${id}`);
            setMember(res);
            setNotes(res?.notes || "");
        } catch (e: any) {
            Alert.alert(t("common.error"), e.message || t("dashboardV2.pages.members.table.errorLoading"));
        } finally {
            setLoading(false);
        }
    }

    async function updateStatus(newStatus: string) {
        try {
            setUpdating(true);
            await apiFetch(`/api/members/${id}`, {
                method: "PATCH",
                body: JSON.stringify({ status: newStatus, notes }),
            });
            Alert.alert(t("common.success"), t("dashboardV2.pages.members.table.updatedSuccessfully"));
            fetchMemberDetail();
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

    if (!member) {
        return (
            <View style={{ flex: 1, backgroundColor: COLORS.background, justifyContent: "center", alignItems: "center", padding: 24 }}>
                <Ionicons name="alert-circle-outline" size={48} color={COLORS.textSecondary} />
                <Text style={{ color: COLORS.text, fontSize: 16, marginTop: 12, textAlign: "center" }}>
                    {t("dashboardV2.pages.members.table.notFound")}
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
            {/* Header Info Card */}
            <View style={{ backgroundColor: COLORS.card, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: COLORS.border }}>
                <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 18, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
                        {member.nameAr || member.nameNl || member.name || "العضو"}
                    </Text>
                    <View style={{
                        backgroundColor: member.status === "accepted" ? "#d1fae5" : member.status === "rejected" ? "#fee2e2" : "#fef3c7",
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 8
                    }}>
                        <Text style={{
                            fontSize: 12,
                            fontWeight: "bold",
                            color: member.status === "accepted" ? "#065f46" : member.status === "rejected" ? "#991b1b" : "#92400e"
                        }}>
                            {member.status || "pending"}
                        </Text>
                    </View>
                </View>

                <View style={{ gap: 8, marginTop: 8 }}>
                    {member.email && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("volunteer.emailLabel")}:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{member.email}</Text>
                        </View>
                    )}
                    {member.whatsapp && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("volunteer.phoneLabel")}:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{member.whatsapp}</Text>
                        </View>
                    )}
                    {member.originCity && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>المدينة الأصلية:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{member.originCity}</Text>
                        </View>
                    )}
                    {member.nlCity && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>مدينة الإقامة في هولندا:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{member.nlCity}</Text>
                        </View>
                    )}
                    {member.profession && (
                        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between" }}>
                            <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>المهنة:</Text>
                            <Text style={{ color: COLORS.text, fontSize: 13, fontWeight: "500" }}>{member.profession}</Text>
                        </View>
                    )}
                </View>
            </View>

            {/* Notes Card */}
            <View style={{ backgroundColor: COLORS.card, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: COLORS.border }}>
                <Text style={{ fontSize: 14, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
                    ملاحظات الإدارة
                </Text>
                <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="أضف ملاحظات أو سبب القبول/الرفض..."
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

            {/* Actions */}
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
                    {updating ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>قبول العضو</Text>}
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

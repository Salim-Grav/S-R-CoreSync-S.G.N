import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Platform, Linking, Alert, FlatList } from "react-native";
import { useEffect, useState, useCallback } from "react";
import { COLORS } from "../constants/colors";
import { apiFetch } from "../lib/api";
import { useI18n } from "../lib/i18n-context";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";

type PlatformKey = "facebook" | "instagram" | "twitter" | "youtube" | "tiktok";

type SocialPost = {
    id: string;
    title: string;
    content: string;
    imageUrl: string | null;
    videoUrl: string | null;
    platforms: PlatformKey[];
    status: "draft" | "pending_board_approval" | "approved" | "changes_requested" | "published" | "failed";
    authorId: string;
    approvedById: string | null;
    approvedAt: string | null;
    boardNote: string | null;
    publishedAt: string | null;
    publishedUrl: string | null;
    locale: string;
    createdAt: string;
    updatedAt: string;
    author: { id: string; name: string | null; email: string | null } | null;
    approvedBy: { id: string; name: string | null; email: string | null } | null;
};

const PLATFORMS: PlatformKey[] = ["facebook", "instagram", "twitter", "youtube", "tiktok"];

const PLATFORM_LABELS: Record<PlatformKey, string> = {
    facebook: "Facebook",
    instagram: "Instagram",
    twitter: "Twitter",
    youtube: "YouTube",
    tiktok: "TikTok",
};

const PLATFORM_URLS: Record<PlatformKey, string> = {
    facebook: "https://www.facebook.com",
    instagram: "https://www.instagram.com",
    twitter: "https://x.com",
    youtube: "https://www.youtube.com",
    tiktok: "https://www.tiktok.com",
};

const STATUS_LABELS: Record<string, string> = {
    draft: "مسودة",
    pending_board_approval: "في انتظار اعتماد المجلس",
    approved: "معتمد",
    changes_requested: "تم طلب تعديلات",
    published: "منشور",
    failed: "فشل",
};

export default function SocialPostsScreen() {
    const { t, isRTL, locale } = useI18n();
    const insets = useSafeAreaInsets();
    const [posts, setPosts] = useState<SocialPost[]>([]);
    const [loading, setLoading] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [reviewOpen, setReviewOpen] = useState<SocialPost | null>(null);
    const [reviewAction, setReviewAction] = useState<"approve" | "request_changes" | "publish" | "fail">("approve");
    const [reviewNote, setReviewNote] = useState("");
    const [postForm, setPostForm] = useState({
        title: "",
        content: "",
        imageUrl: "",
        videoUrl: "",
        platforms: ["facebook", "instagram", "twitter"] as PlatformKey[],
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const loadPosts = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await apiFetch(`/api/social-posts?locale=${locale}&limit=50`);
            setPosts(res.data?.posts || []);
        } catch (err: any) {
            setError(err.message || "فشل تحميل المنشورات");
        } finally {
            setLoading(false);
        }
    }, [locale]);

    useEffect(() => {
        loadPosts();
    }, [loadPosts]);

    const handleCreateSubmit = async () => {
        if (!postForm.title || !postForm.content) {
            setError("العنوان والمحتوى مطلوبان");
            return;
        }
        setBusy(true);
        setError("");
        try {
            await apiFetch("/api/social-posts", {
                method: "POST",
                body: JSON.stringify({
                    title: postForm.title,
                    content: postForm.content,
                    imageUrl: postForm.imageUrl || null,
                    videoUrl: postForm.videoUrl || null,
                    platforms: postForm.platforms,
                    locale,
                }),
            });
            setCreateOpen(false);
            setPostForm({ title: "", content: "", imageUrl: "", videoUrl: "", platforms: ["facebook", "instagram", "twitter"] });
            await loadPosts();
        } catch (err: any) {
            setError(err.message || "فشل إنشاء المنشور");
        } finally {
            setBusy(false);
        }
    };

    const handleReviewSubmit = async () => {
        if (!reviewOpen) return;
        setBusy(true);
        setError("");
        try {
            await apiFetch(`/api/social-posts/${reviewOpen.id}/review`, {
                method: "PATCH",
                body: JSON.stringify({ action: reviewAction, note: reviewNote }),
            });
            setReviewOpen(null);
            setReviewNote("");
            await loadPosts();
        } catch (err: any) {
            setError(err.message || "فشل تنفيذ الإجراء");
        } finally {
            setBusy(false);
        }
    };

    const openPlatform = (url: string | null | undefined) => {
        if (!url) return;
        Linking.openURL(url);
    };

    const statusColor = (status: string) => {
        switch (status) {
            case "approved": return "#16a34a";
            case "published": return "#059669";
            case "changes_requested": return "#d97706";
            case "failed": return "#dc2626";
            case "pending_board_approval": return "#c8a84e";
            default: return "#64748b";
        }
    };

    const renderItem = ({ item }: { item: SocialPost }) => {
        return (
            <View style={{ backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12, padding: 16 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                    <Text style={{ fontSize: 16, fontWeight: "bold", color: COLORS.text, flex: 1 }}>{item.title}</Text>
                    <Text style={{ fontSize: 11, fontWeight: "600", color: statusColor(item.status), paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: statusColor(item.status) + "20" }}>
                        {STATUS_LABELS[item.status] || item.status}
                    </Text>
                </View>
                <Text style={{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 10, lineHeight: 20 }}>{item.content}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                    {item.platforms.map((p) => (
                        <View key={p} style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#f3f4f6", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                            <Text style={{ fontSize: 11, color: COLORS.textSecondary, fontWeight: "600" }}>{PLATFORM_LABELS[p]}</Text>
                        </View>
                    ))}
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ fontSize: 11, color: COLORS.textSecondary }}>
                        {item.author?.name || "-"} • {new Date(item.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                        {item.status === "draft" && (
                            <>
                                <TouchableOpacity
                                    onPress={() => { setReviewOpen(item); setReviewAction("approve"); }}
                                    disabled={busy}
                                    style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#dcfce7", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 }}
                                >
                                    <Text style={{ color: "#16a34a", fontSize: 11, fontWeight: "600" }}>{t("dashboardV2.socialPosts.approve")}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => { setReviewOpen(item); setReviewAction("request_changes"); }}
                                    disabled={busy}
                                    style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fef3c7", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 }}
                                >
                                    <Text style={{ color: "#d97706", fontSize: 11, fontWeight: "600" }}>{t("dashboardV2.socialPosts.requestChanges")}</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {item.status === "approved" && (
                            <TouchableOpacity
                                onPress={() => { setReviewOpen(item); setReviewAction("publish"); }}
                                disabled={busy}
                                style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#dbeafe", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 }}
                            >
                                <Text style={{ color: "#2563eb", fontSize: 11, fontWeight: "600" }}>{t("dashboardV2.socialPosts.publish")}</Text>
                            </TouchableOpacity>
                        )}
                        {item.status === "published" && item.publishedUrl && (
                            <TouchableOpacity
                                onPress={() => openPlatform(item.publishedUrl)}
                                disabled={busy}
                                style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#f3f4f6", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 }}
                            >
                                <Text style={{ color: COLORS.text, fontSize: 11, fontWeight: "600" }}>{t("dashboardV2.socialPosts.openPlatform")}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.background, paddingBottom: insets.bottom }}>
            <ScrollView contentContainerStyle={{ padding: 16 }}>
                <View style={{ marginBottom: 20 }}>
                    <Text style={{ fontSize: 20, fontWeight: "bold", color: COLORS.text, marginBottom: 8 }}>
                        {t("dashboardV2.socialPosts.title")}
                    </Text>
                    <Text style={{ fontSize: 14, color: COLORS.textSecondary }}>
                        {t("dashboardV2.socialPosts.note")}
                    </Text>
                </View>

                {error && (
                    <View style={{ backgroundColor: "#fdecea", borderRadius: 8, padding: 12, marginBottom: 16 }}>
                        <Text style={{ color: "#b91c1c", fontSize: 13 }}>{error}</Text>
                    </View>
                )}

                <TouchableOpacity
                    onPress={() => setCreateOpen(true)}
                    disabled={busy}
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        backgroundColor: COLORS.primary,
                        borderRadius: 8,
                        paddingVertical: 12,
                        marginBottom: 16,
                        opacity: busy ? 0.6 : 1,
                    }}
                >
                    <Text style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                        {busy ? "جاري الإنشاء..." : t("dashboardV2.socialPosts.createPost")}
                    </Text>
                </TouchableOpacity>

                {loading ? (
                    <View style={{ padding: 20, alignItems: "center" }}>
                        <ActivityIndicator size="small" color={COLORS.primary} />
                    </View>
                ) : posts.length === 0 ? (
                    <View style={{ alignItems: "center", padding: 40 }}>
                        <Text style={{ color: COLORS.textSecondary, fontSize: 13 }}>{t("dashboardV2.socialPosts.noSocialPosts")}</Text>
                    </View>
                ) : (
                    <FlatList
                        data={posts}
                        renderItem={renderItem}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={{ paddingBottom: 20 }}
                    />
                )}

                {createOpen && (
                    <View style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0,0,0,0.5)",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 100,
                    }}>
                        <View style={{
                            backgroundColor: COLORS.card,
                            borderRadius: 12,
                            padding: 20,
                            width: "90%",
                            maxWidth: 400,
                        }}>
                            <Text style={{ fontSize: 18, fontWeight: "bold", color: COLORS.text, marginBottom: 16 }}>
                                {t("dashboardV2.socialPosts.createPostTitle")}
                            </Text>

                            <View style={{ marginBottom: 12 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.postTitleLabel")}
                                </Text>
                                <TextInput
                                    value={postForm.title}
                                    onChangeText={(v) => setPostForm({ ...postForm, title: v })}
                                    placeholder={t("dashboardV2.socialPosts.postTitleLabel")}
                                    style={{
                                        backgroundColor: "#f8fafc",
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                        borderRadius: 6,
                                        padding: 10,
                                        color: COLORS.text,
                                        fontSize: 14,
                                    }}
                                />
                            </View>

                            <View style={{ marginBottom: 12 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.postContentLabel")}
                                </Text>
                                <TextInput
                                    value={postForm.content}
                                    onChangeText={(v) => setPostForm({ ...postForm, content: v })}
                                    placeholder={t("dashboardV2.socialPosts.postContentLabel")}
                                    style={{
                                        backgroundColor: "#f8fafc",
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                        borderRadius: 6,
                                        padding: 10,
                                        color: COLORS.text,
                                        fontSize: 14,
                                        minHeight: 80,
                                        textAlignVertical: "top",
                                    }}
                                />
                            </View>

                            <View style={{ marginBottom: 12 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.postImageUrlLabel")}
                                </Text>
                                <TextInput
                                    value={postForm.imageUrl}
                                    onChangeText={(v) => setPostForm({ ...postForm, imageUrl: v })}
                                    placeholder="https://..."
                                    keyboardType="url"
                                    style={{
                                        backgroundColor: "#f8fafc",
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                        borderRadius: 6,
                                        padding: 10,
                                        color: COLORS.text,
                                        fontSize: 14,
                                    }}
                                />
                            </View>

                            <View style={{ marginBottom: 12 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.postVideoUrlLabel")}
                                </Text>
                                <TextInput
                                    value={postForm.videoUrl}
                                    onChangeText={(v) => setPostForm({ ...postForm, videoUrl: v })}
                                    placeholder="https://..."
                                    keyboardType="url"
                                    style={{
                                        backgroundColor: "#f8fafc",
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                        borderRadius: 6,
                                        padding: 10,
                                        color: COLORS.text,
                                        fontSize: 14,
                                    }}
                                />
                            </View>

                            <View style={{ marginBottom: 16 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.postPlatformsLabel")}
                                </Text>
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                    {PLATFORMS.map((p) => (
                                        <TouchableOpacity
                                            key={p}
                                            onPress={() => {
                                                const checked = postForm.platforms.includes(p);
                                                setPostForm({
                                                    ...postForm,
                                                    platforms: checked
                                                        ? postForm.platforms.filter((x) => x !== p)
                                                        : [...postForm.platforms, p],
                                                });
                                            }}
                                            style={{
                                                flexDirection: "row",
                                                alignItems: "center",
                                                gap: 6,
                                                backgroundColor: postForm.platforms.includes(p) ? COLORS.primary : "#f3f4f6",
                                                borderRadius: 20,
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                                borderWidth: 1,
                                                borderColor: postForm.platforms.includes(p) ? COLORS.primary : COLORS.border,
                                            }}
                                        >
                                            <Text style={{ color: postForm.platforms.includes(p) ? "#fff" : COLORS.text, fontSize: 12, fontWeight: "600" }}>
                                                {PLATFORM_LABELS[p]}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <View style={{ flexDirection: "row", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => {
                                        setCreateOpen(false);
                                        setPostForm({ title: "", content: "", imageUrl: "", videoUrl: "", platforms: ["facebook", "instagram", "twitter"] });
                                    }}
                                    style={{
                                        flex: 1,
                                        alignItems: "center",
                                        backgroundColor: "#f3f4f6",
                                        borderRadius: 8,
                                        paddingVertical: 12,
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                    }}
                                >
                                    <Text style={{ color: COLORS.text, fontWeight: "600", fontSize: 14 }}>
                                        إلغاء
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={handleCreateSubmit}
                                    disabled={busy}
                                    style={{
                                        flex: 1,
                                        alignItems: "center",
                                        backgroundColor: COLORS.primary,
                                        borderRadius: 8,
                                        paddingVertical: 12,
                                        opacity: busy ? 0.6 : 1,
                                    }}
                                >
                                    <Text style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                                        {busy ? "جاري..." : "إنشاء"}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                )}

                {reviewOpen && (
                    <View style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: "rgba(0,0,0,0.5)",
                        justifyContent: "center",
                        alignItems: "center",
                        zIndex: 100,
                    }}>
                        <View style={{
                            backgroundColor: COLORS.card,
                            borderRadius: 12,
                            padding: 20,
                            width: "90%",
                            maxWidth: 400,
                        }}>
                            <Text style={{ fontSize: 18, fontWeight: "bold", color: COLORS.text, marginBottom: 16 }}>
                                {t("dashboardV2.socialPosts.reviewTitle")}
                            </Text>

                            <View style={{ marginBottom: 12 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.postContentLabel")}
                                </Text>
                                <TextInput
                                    value={reviewOpen.content}
                                    editable={false}
                                    style={{
                                        backgroundColor: "#fdfcf9",
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                        borderRadius: 6,
                                        padding: 10,
                                        color: COLORS.text,
                                        fontSize: 14,
                                        minHeight: 80,
                                        textAlignVertical: "top",
                                    }}
                                />
                            </View>

                            <View style={{ marginBottom: 12 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.reviewActionLabel")}
                                </Text>
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                                    {[
                                        { value: "approve", label: t("dashboardV2.socialPosts.actionApprove") },
                                        { value: "request_changes", label: t("dashboardV2.socialPosts.actionRequestChanges") },
                                        { value: "publish", label: t("dashboardV2.socialPosts.actionPublish") },
                                        { value: "fail", label: t("dashboardV2.socialPosts.actionFail") },
                                    ].map((opt) => (
                                        <TouchableOpacity
                                            key={opt.value}
                                            onPress={() => setReviewAction(opt.value as any)}
                                            style={{
                                                flexDirection: "row",
                                                alignItems: "center",
                                                gap: 6,
                                                backgroundColor: reviewAction === opt.value ? COLORS.primary : "#f3f4f6",
                                                borderRadius: 20,
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                                borderWidth: 1,
                                                borderColor: reviewAction === opt.value ? COLORS.primary : COLORS.border,
                                            }}
                                        >
                                            <Text style={{ color: reviewAction === opt.value ? "#fff" : COLORS.text, fontSize: 12, fontWeight: "600" }}>
                                                {opt.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <View style={{ marginBottom: 16 }}>
                                <Text style={{ fontSize: 13, fontWeight: "600", color: COLORS.text, marginBottom: 6 }}>
                                    {t("dashboardV2.socialPosts.reviewNoteLabel")}
                                </Text>
                                <TextInput
                                    value={reviewNote}
                                    onChangeText={setReviewNote}
                                    placeholder="أضف ملاحظة للمراجعة..."
                                    style={{
                                        backgroundColor: "#f8fafc",
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                        borderRadius: 6,
                                        padding: 10,
                                        color: COLORS.text,
                                        fontSize: 14,
                                        minHeight: 60,
                                        textAlignVertical: "top",
                                    }}
                                />
                            </View>

                            <View style={{ flexDirection: "row", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => {
                                        setReviewOpen(null);
                                        setReviewNote("");
                                    }}
                                    style={{
                                        flex: 1,
                                        alignItems: "center",
                                        backgroundColor: "#f3f4f6",
                                        borderRadius: 8,
                                        paddingVertical: 12,
                                        borderWidth: 1,
                                        borderColor: COLORS.border,
                                    }}
                                >
                                    <Text style={{ color: COLORS.text, fontWeight: "600", fontSize: 14 }}>
                                        إلغاء
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={handleReviewSubmit}
                                    disabled={busy}
                                    style={{
                                        flex: 1,
                                        alignItems: "center",
                                        backgroundColor: COLORS.primary,
                                        borderRadius: 8,
                                        paddingVertical: 12,
                                        opacity: busy ? 0.6 : 1,
                                    }}
                                >
                                    <Text style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                                        {busy ? "جاري..." : "تطبيق"}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

import { View, Text, FlatList, TouchableOpacity, Image, ActivityIndicator, TextInput, ScrollView, Linking } from "react-native";
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { COLORS } from "../../constants/colors";
import { getNews } from "../../lib/news";
import { apiFetch, getImageUrl, getToken } from "../../lib/api";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../../lib/i18n-context";
import { formatDate } from "../../lib/date";
import { formatMobileDigits } from "../../lib/prayers";
import { localizeAuthor } from "../../lib/author-name";
import { categoryI18nKey } from "../../lib/category-name";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TemplatesShowcase } from "../../components/TemplatesShowcase";

export default function HomeScreen() {
  const router = useRouter();
  const { t, isRTL, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const [posts, setPosts] = useState<any[]>([]);
  const [sections, setSections] = useState<{ key: "community" | "syria" | "general"; title: string; items: any[] }[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [newsScope, setNewsScope] = useState<"" | "community" | "syria" | "partner_general">("");
  const [search, setSearch] = useState("");
  const [ticker, setTicker] = useState<{
    enabled: boolean;
    source: string;
    items: { id: string; title: string; url?: string | null; slug?: string | null; external?: boolean }[];
  } | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    apiFetch(`/breaking-ticker?locale=${locale}`)
      .then((res) => {
        if (res && typeof res.enabled === "boolean") setTicker(res);
      })
      .catch(() => { });
  }, [locale]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const token = await getToken();
      if (mounted) setIsLoggedIn(!!token);
    })();
    return () => { mounted = false; };
  }, []);

  const handleJoinPress = () => {
    if (isLoggedIn) {
      router.push("/join");
    } else {
      router.push("/login?callbackUrl=/join");
    }
  };

  const handleVolunteerPress = () => {
    if (isLoggedIn) {
      router.push("/volunteer");
    } else {
      router.push("/login?callbackUrl=/volunteer");
    }
  };

  const categories = [
    { key: "all", apiValue: "" },
    { key: "communityNews", apiValue: "أخبار الجالية" },
    { key: "syriaNews", apiValue: "أخبار سوريا" },
    { key: "netherlandsNews", apiValue: "أخبار هولندا" },
    { key: "europeNews", apiValue: "أخبار أوروبا" },
    { key: "economy", apiValue: "اقتصاد" },
    { key: "cultureEuronews", apiValue: "ثقافيات" },
    { key: "culture", apiValue: "ثقافة وفن" },
    { key: "services", apiValue: "خدمات" },
    { key: "humanitarian", apiValue: "عمل إنساني" },
    { key: "sports", apiValue: "رياضة" },
    { key: "tech", apiValue: "تكنولوجيا" },
  ];

  const getCategoryTranslation = (cat: string) => {
    if (!cat) return "";
    const key = categoryI18nKey(cat);
    return key ? t(key) : cat;
  };

  useEffect(() => {
    loadNews();
  }, [category, newsScope, locale]);

  async function loadNews() {
    setLoading(true);
    try {
      if (!newsScope && !category) {
        const [commRes, syriaRes, genRes] = await Promise.all([
          getNews(1, undefined, locale, "community"),
          getNews(1, undefined, locale, "syria"),
          getNews(1, undefined, locale, "partner_general"),
        ]);
        const commList = Array.isArray(commRes) ? commRes : commRes.posts || [];
        const syriaList = Array.isArray(syriaRes) ? syriaRes : syriaRes.posts || [];
        const genList = Array.isArray(genRes) ? genRes : genRes.posts || [];
        // نفس ترتيب الرئيسية على الويب: الجالية ← سوريا ← هولندا/عام
        setSections(
          [
            { key: "community" as const, title: t("categories.communityNews"), items: commList.slice(0, 6) },
            { key: "syria" as const, title: t("categories.syriaNews"), items: syriaList.slice(0, 4) },
            { key: "general" as const, title: t("categories.netherlandsNews"), items: genList.slice(0, 4) },
          ].filter((s) => s.items.length > 0)
        );
        setPosts([]);
      } else {
        setSections(null);
        const data = await getNews(1, category || undefined, locale, newsScope || undefined);
        setPosts(Array.isArray(data) ? data : data.posts || []);
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  }

  /**
   * قائمة العرض: بعرض «الكل» نُدرج عنواناً لكل قسم (الجالية/سوريا/هولندا)
   * ليطابق الويب، وبقية الحالات تبقى قائمة مسطّحة.
   */
  const listData: any[] = (() => {
    // البحث يشتغل على كل العناصر حتى في عرض «الكل» (حيث posts فارغة والأقسام هي المصدر)
    if (search) {
      const flat = sections ? sections.flatMap((s) => s.items) : posts;
      return flat.filter((p: any) => p.title?.includes(search));
    }
    if (!sections) return posts;
    const out: any[] = [];
    for (const s of sections) {
      out.push({ __sectionKey: s.key, __sectionTitle: s.title, id: `__h_${s.key}` });
      out.push(...s.items);
    }
    return out;
  })();

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      {/* Controllable Breaking News Ticker */}
      {ticker?.enabled && ticker.items.length > 0 && (
        <View style={{ backgroundColor: "#8b1e1e", paddingHorizontal: 12, paddingVertical: 8, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
          <View style={{ backgroundColor: "#fff", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ fontSize: 11, fontWeight: "bold", color: "#8b1e1e" }}>
              {ticker.source === "syria_tv" ? t("breaking.syriaUpdates") : t("breaking.label")}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 16 }}>
            {ticker.items.map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => {
                  if (item.external && item.url) Linking.openURL(item.url);
                  else if (item.slug) router.push(`/news/${item.slug}`);
                }}
              >
                <Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }} numberOfLines={1}>
                  • {formatMobileDigits(item.title, locale)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Auth-gated CTA Buttons — عمودي على الموبايل، أفقي على الشاشات الكبيرة */}
      {isLoggedIn !== null && (
        <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 10 }}>
          <TouchableOpacity
            onPress={handleJoinPress}
            style={{
              backgroundColor: COLORS.primary,
              borderRadius: 12,
              paddingVertical: 12,
              alignItems: "center",
              flexDirection: isRTL ? "row-reverse" : "row",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <Ionicons name="log-in" size={18} color="#fff" />
            <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>
              {t("home.joinCommunity")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleVolunteerPress}
            style={{
              backgroundColor: "transparent",
              borderWidth: 2,
              borderColor: COLORS.primary,
              borderRadius: 12,
              paddingVertical: 10,
              alignItems: "center",
              flexDirection: isRTL ? "row-reverse" : "row",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <Ionicons name="heart" size={18} color={COLORS.primary} />
            <Text style={{ color: COLORS.primary, fontWeight: "bold", fontSize: 14 }}>
              {t("home.volunteerWithUs")}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Search bar */}
      <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12 }}>
          <Ionicons name="search" size={20} color={COLORS.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t("home.searchPlaceholder")}
            placeholderTextColor={COLORS.textSecondary}
            style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 14, textAlign: isRTL ? "right" : "left" }}
          />
        </View>
      </View>

      {/* Quick Services Carousel */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingVertical: 4, flexDirection: isRTL ? "row-reverse" : "row" }}
        style={{ maxHeight: 72, marginBottom: 8 }}
      >
        <TouchableOpacity
          onPress={() => router.push("/emergency")}
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#DC262615",
            borderWidth: 1,
            borderColor: "#DC262640",
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            minWidth: 70,
          }}
        >
          <Ionicons name="warning" size={20} color="#DC2626" />
          <Text style={{ fontSize: 11, fontWeight: "bold", color: "#DC2626", marginTop: 2 }}>SOS</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/prayers")}
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: COLORS.card,
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            minWidth: 70,
          }}
        >
          <Ionicons name="moon-outline" size={20} color="#CCAA00" />
          <Text style={{ fontSize: 11, fontWeight: "600", color: COLORS.text, marginTop: 2 }}>
            {t("home.quickPrayers")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/brief-scanner")}
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: COLORS.card,
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            minWidth: 70,
          }}
        >
          <Ionicons name="scan-outline" size={20} color="#A855F7" />
          <Text style={{ fontSize: 11, fontWeight: "600", color: COLORS.text, marginTop: 2 }}>
            {t("home.quickScanner")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/inburgering")}
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: COLORS.card,
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            minWidth: 70,
          }}
        >
          <Ionicons name="school-outline" size={20} color="#F59E0B" />
          <Text style={{ fontSize: 11, fontWeight: "600", color: COLORS.text, marginTop: 2 }}>
            {t("home.quickInburgering")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/community-map")}
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: COLORS.card,
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            minWidth: 70,
          }}
        >
          <Ionicons name="map-outline" size={20} color="#0284C7" />
          <Text style={{ fontSize: 11, fontWeight: "600", color: COLORS.text, marginTop: 2 }}>
            {t("home.quickMap")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/marktplaats")}
          style={{
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: COLORS.card,
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
            minWidth: 70,
          }}
        >
          <Ionicons name="gift-outline" size={20} color="#0D9488" />
          <Text style={{ fontSize: 11, fontWeight: "600", color: COLORS.text, marginTop: 2 }}>
            {t("home.quickMarkt")}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Scope Filter: All vs Community vs Syria vs Partner */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", paddingHorizontal: 16, gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        {(["", "community", "syria", "partner_general"] as const).map((scope) => {
          const active = newsScope === scope;
          return (
            <TouchableOpacity
              key={scope || "all"}
              onPress={() => setNewsScope(scope)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                backgroundColor: active ? COLORS.accent : COLORS.card,
                borderWidth: 1,
                borderColor: active ? COLORS.accent : COLORS.border,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#fff" : COLORS.text }}>
                {scope === ""
                  ? t("newsClassification.allScopes")
                  : scope === "community"
                    ? t("newsClassification.communityOnly")
                    : scope === "syria"
                      ? t("nav.syriaNews")
                      : t("newsClassification.partnerGeneral")}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Category filter */}

      <FlatList
        horizontal
        data={categories}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        style={{ maxHeight: 44, marginBottom: 8 }}
        renderItem={({ item }: { item: { key: string; apiValue: string } }) => {
          const isSelected = category === item.apiValue;
          return (
            <TouchableOpacity
              onPress={() => setCategory(item.apiValue)}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 20,
                backgroundColor: isSelected ? COLORS.primary : COLORS.card,
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <Text style={{ color: isSelected ? "#fff" : COLORS.text, fontSize: 13, fontWeight: "500" }}>
                {item.key === "all" ? t("home.all") : t("categories." + item.key)}
              </Text>
            </TouchableOpacity>
          );
        }}
        keyExtractor={(item) => item.key}
      />

      {/* News list */}
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={listData}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 110 + insets.bottom }}
          renderItem={({ item }: { item: any }) => {
            // عنوان قسم (الجالية / سوريا / هولندا) — مطابق لأقسام الويب
            if (item.__sectionTitle) {
              const scope = item.__sectionKey === "general" ? "partner_general" : item.__sectionKey;
              return (
                <TouchableOpacity
                  onPress={() => setNewsScope(scope)}
                  style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginTop: 6,
                    marginBottom: -2,
                  }}
                >
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: COLORS.primary }} />
                    <Text style={{ fontSize: 16, fontWeight: "bold", color: COLORS.text }}>
                      {item.__sectionTitle}
                    </Text>
                  </View>
                  <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              );
            }
            return (
              <TouchableOpacity
                onPress={() => router.push(`/news/${item.slug}`)}
                style={{
                  backgroundColor: COLORS.card,
                  borderRadius: 16,
                  overflow: "hidden",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.08,
                  shadowRadius: 8,
                  elevation: 3,
                }}
              >
                <Image source={{ uri: getImageUrl(item.image, item.title, item.category) }} style={{ width: "100%", height: 180 }} resizeMode="cover" />
                <View style={{ padding: 14 }}>
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, marginBottom: 4, flexWrap: "wrap" }}>
                    <Text style={{ fontSize: 11, color: COLORS.accent, fontWeight: "600" }}>
                      {item.newsCategory === "partner_general"
                        ? t("newsClassification.netherlandsUpdatesBadge")
                        : item.newsCategory === "syria"
                          ? t("newsClassification.syriaBadge")
                          : t("newsClassification.communityStatementBadge")}
                    </Text>
                    <Text style={{ fontSize: 11, color: COLORS.textSecondary }}>
                      · {getCategoryTranslation(item.category)}
                    </Text>
                    {item.isPinned ? (
                      <View style={{ backgroundColor: COLORS.accent, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 }}>
                        <Text style={{ fontSize: 10, fontWeight: "bold", color: "#fff" }}>
                          {t("newsClassification.pinnedBadge")}
                        </Text>
                      </View>
                    ) : null}
                    {item.newsCategory === "partner_general" && item.sourceLabel ? (
                      <View style={{ backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 }}>
                        <Text style={{ fontSize: 10, fontWeight: "600", color: COLORS.textSecondary }}>
                          {item.sourceLabel}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: "bold", color: COLORS.text, marginBottom: 6, lineHeight: 22 }}>
                    {formatMobileDigits(item.title, locale)}
                  </Text>
                  {item.excerpt && (
                    <Text style={{ fontSize: 13, color: COLORS.textSecondary, lineHeight: 19, marginBottom: 8 }} numberOfLines={2}>
                      {formatMobileDigits(item.excerpt, locale)}
                    </Text>
                  )}
                  {item.summary && (
                    <Text style={{ fontSize: 12, color: COLORS.primary, lineHeight: 18, marginBottom: 8 }} numberOfLines={2}>
                      ✨ {formatMobileDigits(item.summary, locale)}
                    </Text>
                  )}
                  <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ fontSize: 11, color: COLORS.textSecondary, flexShrink: 1 }} numberOfLines={1}>
                      {localizeAuthor(item.author?.name, locale)} • {formatDate(item.createdAt, locale)}
                    </Text>
                    <Ionicons name="eye-outline" size={16} color={COLORS.textSecondary} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
          keyExtractor={(item: any) => item.id}
          ListEmptyComponent={
            <View style={{ alignItems: "center", marginTop: 40, paddingHorizontal: 20 }}>
              <Ionicons name="cloud-offline-outline" size={48} color={COLORS.textSecondary} style={{ marginBottom: 12 }} />
              <Text style={{ color: COLORS.text, fontSize: 16, fontWeight: "bold", textAlign: "center", marginBottom: 6 }}>
                {t("home.noNews")}
              </Text>
              <Text style={{ color: COLORS.textSecondary, fontSize: 13, textAlign: "center", marginBottom: 16 }}>
                {t("home.checkConnection")}
              </Text>
              <TouchableOpacity
                onPress={loadNews}
                style={{ backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 }}
              >
                <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>
                  {t("home.retry")}
                </Text>
              </TouchableOpacity>
            </View>
          }
          ListFooterComponent={<TemplatesShowcase />}
        />
      )}
      {/* Floating Action Button for Smart Chat */}
      <TouchableOpacity
        onPress={() => router.push("/messages")}
        style={{
          position: "absolute",
          bottom: 20,
          right: isRTL ? undefined : 20,
          left: isRTL ? 20 : undefined,
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: COLORS.primary,
          justifyContent: "center",
          alignItems: "center",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.2,
          shadowRadius: 5,
          elevation: 6,
          zIndex: 9999,
        }}
      >
        <Ionicons name="chatbubbles" size={24} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

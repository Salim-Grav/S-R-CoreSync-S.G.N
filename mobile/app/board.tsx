import { useEffect, useState } from "react";
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { COLORS } from "../constants/colors";
import { apiFetch } from "../lib/api";
import { CONFIG } from "../constants/config";
import { useI18n } from "../lib/i18n-context";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";

interface BoardMember {
  id: string;
  nameAr: string;
  nameEn: string;
  titleAr: string;
  titleEn?: string;
  image?: string;
  category?: string;
  displayOrder?: number;
  bioPoints?: string[];
}

export default function BoardScreen() {
  const { t, locale, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch("/board")
      .then((data) => {
        if (Array.isArray(data)) setMembers(data);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, []);

  const currentBoard = members.filter((m) => m.category !== "honored_contributors");
  const honored = members
    .filter((m) => m.category === "honored_contributors")
    .sort((a, b) => (a.displayOrder ?? 1) - (b.displayOrder ?? 1));

  const resolveImg = (img?: string) => {
    if (!img) return null;
    if (img.startsWith("http")) return img;
    return `${CONFIG.APP_URL}${img.startsWith("/") ? "" : "/"}${img}`;
  };

  const renderCard = (m: BoardMember, isHonored = false) => {
    const uri = resolveImg(m.image);
    const name = locale === "ar" ? m.nameAr : m.nameEn || m.nameAr;
    const title = locale === "ar" ? m.titleAr : m.titleEn || m.titleAr;
    return (
      <View key={m.id} style={[styles.card, isHonored && styles.honoredCard]}>
        <View style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          {uri ? (
            <Image source={{ uri }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarText}>{name.charAt(0)}</Text>
            </View>
          )}
          <View style={{ flex: 1, alignItems: isRTL ? "flex-end" : "flex-start" }}>
            {isHonored && (
              <View style={styles.honoredBadge}>
                <Text style={styles.honoredBadgeText}>{t("aboutBoard.honoredBadge")}</Text>
              </View>
            )}
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.role}>{title}</Text>
            {Array.isArray(m.bioPoints) && m.bioPoints[0] ? (
              <Text style={[styles.bio, { textAlign: isRTL ? "right" : "left" }]} numberOfLines={3}>
                {m.bioPoints[0]}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ title: t("aboutBoard.title") }} />
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 48 }} />
      ) : members.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.empty}>{t("aboutBoard.empty")}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ ...styles.scroll, paddingBottom: 16 + insets.bottom }}>
          {currentBoard.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { textAlign: isRTL ? "right" : "left" }]}>
                {t("aboutBoard.currentBoard")}
              </Text>
              {currentBoard.map((m) => renderCard(m, false))}
            </View>
          )}

          {honored.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, styles.honoredTitle, { textAlign: isRTL ? "right" : "left" }]}>
                {t("aboutBoard.honoredContributors")}
              </Text>
              {honored.map((m) => renderCard(m, true))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 16, gap: 20 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: COLORS.primary, marginBottom: 4 },
  honoredTitle: { color: "#9A6B12" },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  honoredCard: {
    borderColor: "#E6C77A",
    backgroundColor: "#FFFDF6",
  },
  row: { gap: 12, alignItems: "center" },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: COLORS.border },
  avatarFallback: { backgroundColor: COLORS.primary, justifyContent: "center", alignItems: "center" },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 20 },
  honoredBadge: {
    backgroundColor: "#FEF3C7",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  honoredBadgeText: { fontSize: 10, fontWeight: "700", color: "#92400E" },
  name: { fontSize: 15, fontWeight: "800", color: COLORS.text },
  role: { fontSize: 12, fontWeight: "600", color: COLORS.primary, marginTop: 2 },
  bio: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6, lineHeight: 17 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  empty: { color: COLORS.textSecondary, fontSize: 15 },
});

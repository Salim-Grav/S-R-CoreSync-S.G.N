import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Image, StyleSheet, Linking, Alert } from "react-native";
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { COLORS } from "../constants/colors";
import { CONFIG } from "../constants/config";
import { apiFetch, getToken } from "../lib/api";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../lib/i18n-context";

interface ServiceMember {
  id: string;
  nameAr: string;
  profession: string;
  nlCity: string;
  nlProvincie: string;
  serviceDescription: string | null;
  avatar: string | null;
  whatsapp: string;
  avgRating: number;
  reviewCount: number;
  userId: string;
}

const NL_PROVINCES = [
  "Zuid-Holland", "Noord-Holland", "Utrecht", "Gelderland", "Noord-Brabant",
  "Overijssel", "Flevoland", "Groningen", "Friesland", "Drenthe", "Zeeland", "Limburg",
];

export default function ServicesScreen() {
  const { t, isRTL, locale } = useI18n();
  const router = useRouter();
  const [members, setMembers] = useState<ServiceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [quota, setQuota] = useState<{
    membershipType: string;
    unlimited: boolean;
    allowed: boolean;
    freeUsesRemaining: number;
  } | null>(null);

  useEffect(() => {
    loadQuotaStatus();
  }, []);

  const loadQuotaStatus = async () => {
    const token = await getToken();
    if (!token) {
      setAuthenticated(false);
      setQuota(null);
      return;
    }
    try {
      const res = await apiFetch("/services/usage");
      setAuthenticated(true);
      if (res?.quota) setQuota(res.quota);
    } catch {
      setAuthenticated(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, [q, city, province]);

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (city) params.set("city", city);
      if (province) params.set("province", province);
      const data = await apiFetch(`/members/services?${params.toString()}`);
      setMembers(data.members || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const isSmartLocked = authenticated === false || (authenticated === true && quota !== null && !quota.allowed);

  const openUpgradeOrLogin = () => {
    if (authenticated === false) {
      Alert.alert(t("serviceQuota.signInRequired"), "", [
        { text: t("serviceQuota.close"), style: "cancel" },
        { text: t("serviceQuota.registerFree"), onPress: () => router.push("/register") },
      ]);
      return;
    }
    Alert.alert(
      quota?.membershipType === "expired" ? t("serviceQuota.expiredTitle") : t("serviceQuota.limitReachedTitle"),
      t("serviceQuota.limitReachedDesc"),
      [
        { text: t("serviceQuota.close"), style: "cancel" },
        { text: t("serviceQuota.requestRenewal"), onPress: () => Linking.openURL(`${CONFIG.APP_URL}/${locale}/pricing`) },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* Membership & Quota Status Banner + Smart Tools Gate */}
      <View style={styles.quotaBannerWrap}>
        {authenticated === false ? (
          <TouchableOpacity onPress={() => router.push("/register")} style={[styles.alertBanner, styles.alertWarn]}>
            <Text style={styles.alertWarnText}>
              🔒 {t("serviceQuota.signInRequired")} — {t("serviceQuota.registerFree")}
            </Text>
          </TouchableOpacity>
        ) : quota && !quota.allowed ? (
          <TouchableOpacity onPress={() => Linking.openURL(`${CONFIG.APP_URL}/${locale}/pricing`)} style={[styles.alertBanner, styles.alertWarn]}>
            <Text style={styles.alertWarnText}>
              🔒 {quota.membershipType === "expired" ? t("serviceQuota.expiredTitle") : t("serviceQuota.limitReachedTitle")} — {t("serviceQuota.requestRenewal")}
            </Text>
          </TouchableOpacity>
        ) : quota && !quota.unlimited ? (
          <View style={[styles.alertBanner, styles.alertInfo]}>
            <Text style={styles.alertInfoText}>
              ✅ {t("serviceQuota.remainingBanner").replace("{count}", String(quota.freeUsesRemaining))}
            </Text>
          </View>
        ) : quota?.unlimited ? (
          <View style={[styles.alertBanner, styles.alertInfo]}>
            <Text style={styles.alertInfoText}>✅ {t("serviceQuota.badgeActiveMember")}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          onPress={() => (isSmartLocked ? openUpgradeOrLogin() : router.push("/brief-scanner"))}
          style={[styles.smartToolCard, isSmartLocked && styles.smartToolCardLocked, { flexDirection: isRTL ? "row-reverse" : "row" }]}
        >
          <Ionicons name={isSmartLocked ? "lock-closed" : "scan-outline"} size={20} color={isSmartLocked ? "#DC2626" : COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.smartToolTitle}>{t("tabs.briefScanner")}</Text>
            <Text style={styles.smartToolSub}>
              {isSmartLocked ? t("serviceQuota.lockedCta") : t("serviceQuota.enterService")}
            </Text>
          </View>
          <View style={[styles.smartBadge, { backgroundColor: isSmartLocked ? "#DC2626" : "#198754" }]}>
            <Text style={styles.smartBadgeText}>
              {isSmartLocked ? t("serviceQuota.statusLocked") : t("serviceQuota.statusAvailable")}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/prayers")}
          style={[styles.smartToolCard, { flexDirection: isRTL ? "row-reverse" : "row" }]}
        >
          <Ionicons name="moon-outline" size={20} color="#059669" />
          <View style={{ flex: 1 }}>
            <Text style={styles.smartToolTitle}>{t("servicesDirectory.prayersTitle")}</Text>
            <Text style={styles.smartToolSub}>{t("servicesDirectory.prayersDesc")}</Text>
          </View>
          <View style={[styles.smartBadge, { backgroundColor: "#059669" }]}>
            <Text style={styles.smartBadgeText}>{t("servicesDirectory.publicAccessBadge")}</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.searchSection}>
        <View style={[styles.searchBar, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <Ionicons name="search" size={20} color={COLORS.textSecondary} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t("directory.search")}
            placeholderTextColor={COLORS.textSecondary}
            style={[styles.input, { textAlign: isRTL ? "right" : "left" }]}
          />
        </View>
        <View style={[styles.searchBar, { flexDirection: isRTL ? "row-reverse" : "row", marginTop: 8 }]}>
          <Ionicons name="location-outline" size={20} color={COLORS.textSecondary} />
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder={t("directory.cityPlaceholder")}
            placeholderTextColor={COLORS.textSecondary}
            style={[styles.input, { textAlign: isRTL ? "right" : "left" }]}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8, gap: 8, flexDirection: isRTL ? "row-reverse" : "row" }}>
          <TouchableOpacity
            onPress={() => setProvince("")}
            style={[styles.provinceTab, province === "" && styles.provinceTabActive]}
          >
            <Text style={[styles.provinceTabText, province === "" && styles.provinceTabTextActive]}>{t("home.all")}</Text>
          </TouchableOpacity>
          {NL_PROVINCES.map(p => (
            <TouchableOpacity
              key={p}
              onPress={() => setProvince(p)}
              style={[styles.provinceTab, province === p && styles.provinceTabActive]}
            >
              <Text style={[styles.provinceTabText, province === p && styles.provinceTabTextActive]}>{p}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : members.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="people-outline" size={64} color={COLORS.border} />
          <Text style={styles.emptyText}>{t("directory.noResults")}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          {members.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={[styles.cardHeader, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <View style={styles.avatar}>
                  {item.avatar ? (
                    <Image source={{ uri: item.avatar }} style={styles.avatarImg} />
                  ) : (
                    <Text style={styles.avatarText}>{item.nameAr.charAt(0)}</Text>
                  )}
                </View>
                <View style={[styles.headerInfo, { alignItems: isRTL ? "flex-end" : "flex-start" }]}>
                  <Text style={styles.nameAr}>{item.nameAr}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                    <Ionicons name="star" size={12} color={item.avgRating > 0 ? COLORS.accent : COLORS.border} />
                    <Text style={{ fontSize: 11, fontWeight: "bold", color: COLORS.text }}>{item.avgRating > 0 ? item.avgRating.toFixed(1) : "—"}</Text>
                    <Text style={{ fontSize: 10, color: COLORS.textSecondary }}>({item.reviewCount})</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.professionRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <Ionicons name="briefcase-outline" size={16} color={COLORS.primary} />
                <Text style={styles.professionText}>{item.profession}</Text>
              </View>

              <Text style={[styles.desc, { textAlign: isRTL ? "right" : "left" }]}>
                {item.serviceDescription}
              </Text>

              <View style={[styles.cardFooter, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <View style={[styles.cityRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                  <Ionicons name="pin-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.cityText}>{item.nlCity}</Text>
                </View>

                <View style={{ flexDirection: "row", gap: 8 }}>
                  {item.userId ? (
                    <TouchableOpacity
                      style={[styles.contactBtn, { backgroundColor: COLORS.primary }]}
                      onPress={() => router.push({ pathname: "/direct-chat", params: { userId: item.userId, name: item.nameAr } })}
                    >
                      <Ionicons name="chatbubble-outline" size={18} color="#fff" />
                      <Text style={styles.contactBtnText}>{t("directory.chat")}</Text>
                    </TouchableOpacity>
                  ) : null}

                  {item.whatsapp ? (
                    <TouchableOpacity
                      style={styles.contactBtn}
                      onPress={() => Linking.openURL(`https://wa.me/${item.whatsapp.replace(/[^0-9]/g, '')}`)}
                    >
                      <Ionicons name="logo-whatsapp" size={18} color="#fff" />
                      <Text style={styles.contactBtnText}>WhatsApp</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  searchSection: { padding: 16, backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  searchBar: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  input: { flex: 1, height: "100%", fontSize: 14, color: COLORS.text, paddingHorizontal: 8 },
  scroll: { padding: 16, gap: 16 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40 },
  emptyText: { marginTop: 12, color: COLORS.textSecondary, fontSize: 16 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.border, elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardHeader: { gap: 12, marginBottom: 12 },
  avatar: { width: 50, height: 50, borderRadius: 12, backgroundColor: COLORS.primary, justifyContent: "center", alignItems: "center", overflow: "hidden" },
  avatarImg: { width: "100%", height: "100%" },
  avatarText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  headerInfo: { flex: 1 },
  nameAr: { fontSize: 16, fontWeight: "bold", color: COLORS.text },
  nameNl: { fontSize: 12, color: COLORS.textSecondary },
  professionRow: { alignItems: "center", gap: 6, marginBottom: 8 },
  professionText: { fontSize: 14, fontWeight: "bold", color: COLORS.primary },
  desc: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 18, marginBottom: 16 },
  cardFooter: { justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  cityRow: { alignItems: "center", gap: 4 },
  cityText: { fontSize: 12, color: COLORS.textSecondary },
  contactBtn: { backgroundColor: "#25D366", flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, gap: 6 },
  contactBtnText: { color: "#fff", fontWeight: "bold", fontSize: 13 },
  provinceTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  provinceTabActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  provinceTabText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: "600",
  },
  provinceTabTextActive: {
    color: "#fff",
  },
  quotaBannerWrap: { paddingHorizontal: 16, paddingTop: 12, gap: 8, backgroundColor: COLORS.card },
  alertBanner: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1 },
  alertWarn: { backgroundColor: "#FFF3CD", borderColor: "#FFEEBA" },
  alertWarnText: { fontSize: 12, fontWeight: "700", color: "#856404" },
  alertInfo: { backgroundColor: "#D1E7DD", borderColor: "#BADBCC" },
  alertInfoText: { fontSize: 12, fontWeight: "700", color: "#0F5132" },
  smartToolCard: {
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  smartToolCardLocked: { opacity: 0.85, borderColor: "#FCA5A5" },
  smartToolTitle: { fontSize: 14, fontWeight: "700", color: COLORS.text },
  smartToolSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  smartBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  smartBadgeText: { fontSize: 11, fontWeight: "bold", color: "#fff" },
});

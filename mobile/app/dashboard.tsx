import { View, Text, ActivityIndicator, ScrollView, TouchableOpacity, useWindowDimensions } from "react-native";
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { COLORS } from "../constants/colors";
import { getStats } from "../lib/stats";
import { getPendingAlerts } from "../lib/api";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../lib/i18n-context";
import { formatMobileDigits } from "../lib/prayers";

export default function DashboardScreen() {
  const router = useRouter();
  const { t, locale, isRTL } = useI18n();
  const { width } = useWindowDimensions();
  const [stats, setStats] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAlertsList, setShowAlertsList] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setRefreshing(true);
      const [statsData, alertsData] = await Promise.all([
        getStats().catch(() => null),
        getPendingAlerts().catch(() => []),
      ]);
      setStats(statsData);
      setAlerts(Array.isArray(alertsData) ? alertsData : alertsData?.items || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  const formatDigits = (val: number | string) => {
    const str = typeof val === "number" ? val.toLocaleString() : String(val);
    return formatMobileDigits(str, locale);
  };

  if (loading) {
    return <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />;
  }

  // The only number shown here is what /api/stats returns (actual image coverage) — no estimated fallback.
  const vitality: number | undefined = stats?.vitalityScore;

  // Every value comes from the API; fake notes (+14%, 12 Prov., 100%) were removed.
  const cards = [
    { icon: "people" as const, label: t("dashboard.users"), value: stats?.users ?? 0, color: "#1a5632" },
    { icon: "eye" as const, label: t("dashboard.totalViews"), value: stats?.totalViews ?? 0, color: "#dc2626" },
    { icon: "newspaper" as const, label: t("dashboard.posts"), value: stats?.posts ?? 0, color: "#2563eb" },
    { icon: "calendar" as const, label: t("dashboard.events"), value: stats?.events ?? 0, color: "#c8a84e" },
    { icon: "heart" as const, label: t("dashboard.overviewStats.volunteers"), value: stats?.volunteers ?? 0, color: "#9333ea" },
  ];

  // توزيع ديناميكي بين الهواتف والأجهزة اللوحية: عمود واحد على الهاتف، عمودان على التابلت
  const isTablet = width >= 768;
  const cardWidth = isTablet ? "48%" : "100%";

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16, gap: 16 }}>
      {/* Executive Command Header */}
      <View style={{ backgroundColor: "#113d22", borderRadius: 24, padding: 20, gap: 12, borderWidth: 1, borderColor: "#1a5632" }}>
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
            <Ionicons name="sparkles" size={16} color="#c8a84e" />
            <Text style={{ color: "#edd28a", fontSize: 12, fontWeight: "bold" }}>
              {t("dashboard.execHeader")}
            </Text>
          </View>
          <TouchableOpacity onPress={loadData} disabled={refreshing}>
            <Ionicons name="reload" size={16} color="#c8a84e" />
          </TouchableOpacity>
        </View>

        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#ffffff", textAlign: isRTL ? "right" : "left" }}>
          {t("dashboard.orgTitleMobile")}
        </Text>

        {/* Vitality Gauge Strip */}
        <View style={{ backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 16, padding: 12, flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 11, color: "#edd28a", fontWeight: "bold" }}>
              {t("dashboard.platformVitality")}
            </Text>
            <Text style={{ fontSize: 10, color: "rgba(255,255,255,0.8)" }}>
              {t("dashboard.vitalityNote")}
            </Text>
          </View>
          <View style={{ backgroundColor: "#c8a84e", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ fontSize: typeof vitality === "number" ? 14 : 10, fontWeight: "bold", color: "#0c2e17" }}>
              {typeof vitality === "number" ? `${formatDigits(vitality)}%` : t("dashboard.dataNotAvailable")}
            </Text>
          </View>
        </View>
      </View>

      {/* Bento Grid - توزيع ديناميكي حسب حجم الشاشة */}
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
        {cards.map((card, index) => (
          <View key={index} style={{ width: cardWidth, backgroundColor: COLORS.card, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: "rgba(0,0,0,0.05)" }}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: `${card.color}15`, justifyContent: "center", alignItems: "center" }}>
                <Ionicons name={card.icon} size={20} color={card.color} />
              </View>
            </View>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 22, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
                {typeof card.value === "number" ? formatDigits(card.value) : card.value}
              </Text>
              <Text style={{ fontSize: 11, color: COLORS.textSecondary, textAlign: isRTL ? "right" : "left" }} numberOfLines={1}>
                {card.label}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Pending Alerts Card */}
      <View style={{ backgroundColor: COLORS.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.border, gap: 12 }}>
        <TouchableOpacity
          onPress={() => setShowAlertsList(!showAlertsList)}
          style={{ flexDirection: isRTL ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}
        >
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: "#f59e0b15", justifyContent: "center", alignItems: "center" }}>
              <Ionicons name="notifications-outline" size={18} color="#f59e0b" />
            </View>
            <View>
              <Text style={{ fontSize: 15, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
                {t("dashboardV2.pendingAlerts")}
              </Text>
              <Text style={{ fontSize: 11, color: COLORS.textSecondary, textAlign: isRTL ? "right" : "left" }}>
                {formatDigits(alerts.length)} {t("dashboard.overviewStats.volunteers") || "عناصر معلقة"}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
            <View style={{ backgroundColor: "#f59e0b20", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: "bold", color: "#d97706" }}>
                {formatDigits(alerts.length)}
              </Text>
            </View>
            <Ionicons name={showAlertsList ? "chevron-up" : "chevron-down"} size={16} color={COLORS.textSecondary} />
          </View>
        </TouchableOpacity>

        {showAlertsList && (
          <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 }}>
            {alerts.length === 0 ? (
              <Text style={{ fontSize: 13, color: COLORS.textSecondary, textAlign: "center", paddingVertical: 8 }}>
                لا توجد تنبيهات معلقة حالياً
              </Text>
            ) : (
              alerts.slice(0, 5).map((item: any, idx: number) => (
                <View
                  key={item.id || idx}
                  style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    backgroundColor: COLORS.background,
                    padding: 10,
                    borderRadius: 12,
                  }}
                >
                  <View style={{ gap: 2, flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "bold", color: COLORS.text, textAlign: isRTL ? "right" : "left" }} numberOfLines={1}>
                      {item.title || item.name || "طلب جديد"}
                    </Text>
                    <Text style={{ fontSize: 11, color: COLORS.textSecondary, textAlign: isRTL ? "right" : "left" }}>
                      {item.type === "member" ? t("dashboardV2.newMember") : item.type === "volunteer" ? t("dashboardV2.newVolunteer") : (item.subtitle || item.category || "")}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      if (item.type === "member") {
                        router.push(`/member-detail?id=${item.id}`);
                      } else if (item.type === "volunteer") {
                        router.push(`/volunteer-detail?id=${item.id}`);
                      } else if (item.url) {
                        router.push(item.url);
                      }
                    }}
                    style={{ backgroundColor: COLORS.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                  >
                    <Text style={{ fontSize: 11, color: "#fff", fontWeight: "bold" }}>{t("common.view")}</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}
      </View>

      <TouchableOpacity
        onPress={() => router.push("/work-plans")}
        style={{
          backgroundColor: COLORS.primary,
          borderRadius: 16,
          padding: 16,
          flexDirection: isRTL ? "row-reverse" : "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="briefcase-outline" size={20} color="#edd28a" />
          <Text style={{ color: "#fff", fontWeight: "bold", fontSize: 14 }}>
            {t("dashboardV2.pages.workPlans.title")}
          </Text>
        </View>
        <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color="#edd28a" />
      </TouchableOpacity>
    </ScrollView>
  );
}

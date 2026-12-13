import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Linking, StyleSheet, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";
import { CONFIG } from "../constants/config";
import { useI18n } from "../lib/i18n-context";
import { apiFetch } from "../lib/api";
import { formatMobileDigits } from "../lib/prayers";

const PROVINCE_META: Record<string, { isoCode: string; color: string; ar: string; en: string; nl: string; cities: { ar: string; en: string; nl: string } }> = {
  "Groningen":     { isoCode: "NL-GR", color: "#bce784", ar: "خرونينغن",    en: "Groningen",     nl: "Groningen",     cities: { ar: "خرونينغن، دلفزايل، فيندام", en: "Groningen, Delfzijl, Veendam", nl: "Groningen, Delfzijl, Veendam" } },
  "Friesland":     { isoCode: "NL-FR", color: "#93c5fd", ar: "فريزلاند",    en: "Friesland",     nl: "Friesland",     cities: { ar: "ليوفاردن، سنيك، هيرينفين", en: "Leeuwarden, Sneek, Heerenveen", nl: "Leeuwarden, Sneek, Heerenveen" } },
  "Drenthe":       { isoCode: "NL-DR", color: "#d8b4fe", ar: "درينته",      en: "Drenthe",       nl: "Drenthe",       cities: { ar: "أسن، إيمين، هوخيفين", en: "Assen, Emmen, Hoogeveen", nl: "Assen, Emmen, Hoogeveen" } },
  "Overijssel":    { isoCode: "NL-OV", color: "#fdba74", ar: "أوفرايسل",    en: "Overijssel",    nl: "Overijssel",    cities: { ar: "إنسخيده، زفوله، ديفينتر", en: "Enschede, Zwolle, Deventer", nl: "Enschede, Zwolle, Deventer" } },
  "Flevoland":     { isoCode: "NL-FL", color: "#c4b5fd", ar: "فليفولاند",   en: "Flevoland",     nl: "Flevoland",     cities: { ar: "ألميره، ليليستاد، إيميلورد", en: "Almere, Lelystad, Emmeloord", nl: "Almere, Lelystad, Emmeloord" } },
  "Noord-Holland": { isoCode: "NL-NH", color: "#fde047", ar: "شمال هولندا", en: "North Holland", nl: "Noord-Holland", cities: { ar: "أمستردام، هارلم، ألكمار، زاندام", en: "Amsterdam, Haarlem, Alkmaar, Zaandam", nl: "Amsterdam, Haarlem, Alkmaar, Zaandam" } },
  "Utrecht":       { isoCode: "NL-UT", color: "#bef264", ar: "أوتريخت",     en: "Utrecht",       nl: "Utrecht",       cities: { ar: "أوتريخت، أمرسفورت، زايست", en: "Utrecht, Amersfoort, Zeist", nl: "Utrecht, Amersfoort, Zeist" } },
  "Zuid-Holland":  { isoCode: "NL-ZH", color: "#f9a8d4", ar: "جنوب هولندا", en: "South Holland", nl: "Zuid-Holland",  cities: { ar: "روتردام، لاهاي، ليدن، دلفت", en: "Rotterdam, The Hague, Leiden, Delft", nl: "Rotterdam, Den Haag, Leiden, Delft" } },
  "Gelderland":    { isoCode: "NL-GE", color: "#fb923c", ar: "خيلدرلاند",   en: "Gelderland",    nl: "Gelderland",    cities: { ar: "آرنهم، نايميخن، أبلدورن", en: "Arnhem, Nijmegen, Apeldoorn", nl: "Arnhem, Nijmegen, Apeldoorn" } },
  "Zeeland":       { isoCode: "NL-ZE", color: "#6ee7b7", ar: "زيلاند",      en: "Zeeland",       nl: "Zeeland",       cities: { ar: "ميديلبورخ، فليسينغن، خوس", en: "Middelburg, Vlissingen, Goes", nl: "Middelburg, Vlissingen, Goes" } },
  "Noord-Brabant": { isoCode: "NL-NB", color: "#7dd3fc", ar: "شمال برابنت", en: "North Brabant", nl: "Noord-Brabant", cities: { ar: "إيندهوفن، تيلبورغ، بريدا", en: "Eindhoven, Tilburg, Breda", nl: "Eindhoven, Tilburg, Breda" } },
  "Limburg":       { isoCode: "NL-LI", color: "#e879f9", ar: "ليمبورخ",     en: "Limburg",       nl: "Limburg",       cities: { ar: "ماستريخت، فينلو، رورموند", en: "Maastricht, Venlo, Roermond", nl: "Maastricht, Venlo, Roermond" } },
};

interface CommunityLocation {
  id: string;
  name: string;
  category: "center" | "doctor" | "discount" | "mosque";
  categoryLabel: string;
  province: string;
  city: string;
  address: string;
  phone?: string;
  discountBadge?: string;
}

const LOCATIONS: CommunityLocation[] = [
  {
    id: "sgn-hq",
    name: "communityMap.locationSgnHq",
    category: "center",
    categoryLabel: "communityMap.categorySgnHq",
    province: "Zuid-Holland",
    city: "Den Haag",
    address: "Laan van Meerdervoort 53-D, 2517 AE Den Haag",
    phone: "+31684603406",
  },
  {
    id: "dr-ahmad-rotterdam",
    name: "communityMap.locationDrAhmad",
    category: "doctor",
    categoryLabel: "communityMap.categoryDrAhmad",
    province: "Zuid-Holland",
    city: "Rotterdam",
    address: "Coolsingel 104, Rotterdam",
    phone: "+31102003000",
  },
  {
    id: "damas-market-amsterdam",
    name: "communityMap.locationDamas",
    category: "discount",
    categoryLabel: "communityMap.categoryDamas",
    province: "Noord-Holland",
    city: "Amsterdam",
    address: "Kinkerstraat 72, Amsterdam",
    discountBadge: "communityMap.discountBadge",
    phone: "+31206123456",
  },
  {
    id: "utrecht-cultural-center",
    name: "communityMap.locationUtrecht",
    category: "center",
    categoryLabel: "communityMap.categoryUtrecht",
    province: "Utrecht",
    city: "Utrecht",
    address: "Vleutenseweg 280, Utrecht",
    phone: "+31302934567",
  },
  {
    id: "eindhoven-translator",
    name: "communityMap.locationEindhoven",
    category: "center",
    categoryLabel: "communityMap.categoryEindhoven",
    province: "Noord-Brabant",
    city: "Eindhoven",
    address: "Stratumsedijk 45, Eindhoven",
    phone: "+31402345678",
  },
];

const PROVINCES = [
  "communityMap.provinceAll",
  "Zuid-Holland",
  "Noord-Holland",
  "Utrecht",
  "Gelderland",
  "Noord-Brabant",
  "Overijssel",
  "Flevoland",
  "Groningen",
  "Friesland",
  "Drenthe",
  "Zeeland",
  "Limburg",
];

export default function CommunityMapScreen() {
  const { t, isRTL, locale } = useI18n();
  const activeLocale = (locale === "nl" || locale === "en" ? locale : "ar") as "ar" | "en" | "nl";
  const [selectedProvince, setSelectedProvince] = useState("communityMap.provinceAll");
  const [search, setSearch] = useState("");
  const [provinceStats, setProvinceStats] = useState<{
    total: number;
    byName: Record<string, number>;
    byCode: Record<string, number>;
  } | null>(null);

  useEffect(() => {
    apiFetch("/public/province-stats")
      .then((res) => {
        if (res && typeof res.total === "number") {
          setProvinceStats({
            total: res.total,
            byName: res.byName || {},
            byCode: res.byCode || {},
          });
        }
      })
      .catch(() => {});
  }, []);

  const filtered = LOCATIONS.filter(loc => {
    const matchProv = selectedProvince === "communityMap.provinceAll" || loc.province === selectedProvince;
    const locName = t(loc.name);
    const matchSearch = !search || locName.toLowerCase().includes(search.toLowerCase()) || loc.city.toLowerCase().includes(search.toLowerCase());
    return matchProv && matchSearch;
  });

  const openMap = (address: string) => {
    const query = encodeURIComponent(address);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
  };

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case "center": return "business-outline" as const;
      case "doctor": return "medkit-outline" as const;
      case "discount": return "pricetag-outline" as const;
      default: return "location-outline" as const;
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.banner}>
        <View style={styles.badge}>
          <Ionicons name="map" size={16} color="#0284C7" />
          <Text style={styles.badgeText}>COMMUNITY DIRECTORY & MAP</Text>
        </View>
        <Text style={[styles.title, { textAlign: isRTL ? "right" : "left" }]}>
          {t("nav.communityMap")}
        </Text>
        <Text style={[styles.subtitle, { textAlign: isRTL ? "right" : "left" }]}>
          {t("nav.communityMapSub")}
        </Text>
      </View>

      {/* Search Input */}
      <View style={[styles.searchBar, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Ionicons name="search" size={20} color={COLORS.textSecondary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t("communityMap.searchPlaceholder")}
          placeholderTextColor={COLORS.textSecondary}
          style={[styles.input, { textAlign: isRTL ? "right" : "left" }]}
        />
      </View>

      {/* Provinces Filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.provinceRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}
      >
        {(() => {
          const vals = Object.values(provinceStats?.byName || {});
          const maxProvCount = vals.length > 0 ? Math.max(...vals) : 0;
          const getDotColor = (c: number | undefined) => {
            if (!c || c <= 0 || maxProvCount <= 0) return "#cbd5e1";
            const ratio = c / maxProvCount;
            if (ratio <= 0.33) return "#a7f3d0";
            if (ratio <= 0.66) return "#34d399";
            return "#059669";
          };
          return PROVINCES.map((p) => {
            const isSelected = p === selectedProvince;
            const liveCount =
              p === "communityMap.provinceAll"
                ? provinceStats?.total
                : provinceStats?.byName?.[p];
            const meta = PROVINCE_META[p];
            const dotColor = getDotColor(typeof liveCount === "number" ? liveCount : 0);
            return (
              <TouchableOpacity
                key={p}
                onPress={() => setSelectedProvince(p)}
                style={[styles.chip, isSelected && styles.chipSelected, { flexDirection: "row", alignItems: "center", gap: 6 }]}
              >
                {meta && (
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dotColor, borderWidth: 1, borderColor: "#1e293b55" }} />
                )}
                <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                  {meta ? meta[activeLocale] : t(p)}
                  {typeof liveCount === "number" ? ` (${formatMobileDigits(String(liveCount), locale)})` : ""}
                </Text>
              </TouchableOpacity>
            );
          });
        })()}
      </ScrollView>

      {/* Live Province Member Stats Summary + Join CTA */}
      {provinceStats && (() => {
        const meta = PROVINCE_META[selectedProvince];
        const liveVal = meta ? (provinceStats.byName[selectedProvince] ?? 0) : provinceStats.total;
        const vals = Object.values(provinceStats.byName || {});
        const maxProvCount = vals.length > 0 ? Math.max(...vals) : 0;
        const ratio = maxProvCount > 0 ? liveVal / maxProvCount : 0;
        const densityLabel = !meta
          ? t("provinceMap.liveDbStatsBadge")
          : liveVal <= 0
            ? t("provinceMap.noMembersLabel")
            : ratio <= 0.33
              ? t("provinceMap.lowDensityLabel")
              : ratio <= 0.66
                ? t("provinceMap.mediumDensityLabel")
                : t("provinceMap.highDensityLabel");
        const densityBg = !meta
          ? "#e0f2fe"
          : liveVal <= 0
            ? "#f1f5f9"
            : ratio <= 0.33
              ? "#d1fae5"
              : ratio <= 0.66
                ? "#a7f3d0"
                : "#059669";
        const densityText = !meta
          ? "#0369a1"
          : liveVal <= 0
            ? "#475569"
            : ratio > 0.66
              ? "#ffffff"
              : "#065f46";
        const joinUrl = meta
          ? `${CONFIG.APP_URL}/${locale}/join?province=${meta.isoCode}`
          : `${CONFIG.APP_URL}/${locale}/join`;
        return (
          <View style={{ backgroundColor: COLORS.card, borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: COLORS.border, gap: 8 }}>
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <View style={{ backgroundColor: densityBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: densityText }}>{densityLabel}</Text>
              </View>
              {meta && provinceStats.total > 0 && (
                <Text style={{ fontSize: 11, color: COLORS.textSecondary, fontWeight: "600" }}>
                  {t("provinceMap.shareLabel")}: {formatMobileDigits(String(Math.round((liveVal / provinceStats.total) * 100)), locale)}%
                </Text>
              )}
            </View>
            <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
              {meta
                ? `${t("provinceMap.selectedProvinceLabel")} ${meta[activeLocale]} (${meta.isoCode}) | ${t("provinceMap.totalRegisteredLabel")} ${formatMobileDigits(String(liveVal), locale)} ${t("provinceMap.memberUnit")}`
                : `${t("provinceMap.totalRegisteredLabel")} ${formatMobileDigits(String(liveVal), locale)} ${t("provinceMap.memberUnit")}`}
            </Text>
            {meta && (
              <Text style={{ fontSize: 12, color: COLORS.textSecondary, textAlign: isRTL ? "right" : "left" }}>
                {t("provinceMap.mainCitiesLabel")} {meta.cities[activeLocale]}
              </Text>
            )}
            <TouchableOpacity
              onPress={() => Linking.openURL(joinUrl)}
              style={{ backgroundColor: COLORS.primary, borderRadius: 10, paddingVertical: 10, alignItems: "center", marginTop: 2 }}
            >
              <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>
                {meta
                  ? t("provinceMap.joinProvinceCta").replace("{province}", meta[activeLocale])
                  : t("provinceMap.joinDefaultCta")}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })()}

      {/* Locations List */}
      <View style={styles.listContainer}>
        {filtered.map((item) => (
          <View key={item.id} style={styles.locationCard}>
            <View style={[styles.cardTop, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <View style={styles.iconBg}>
                <Ionicons name={getCategoryIcon(item.category)} size={22} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1, paddingHorizontal: 10 }}>
                <Text style={[styles.locName, { textAlign: isRTL ? "right" : "left" }]}>
                  {t(item.name)}
                </Text>
                <Text style={[styles.locCategory, { textAlign: isRTL ? "right" : "left" }]}>
                  {t(item.categoryLabel)} • {item.city} ({item.province})
                </Text>
              </View>
            </View>

            {item.discountBadge && (
              <View style={[styles.discountBadge, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
                <Ionicons name="gift-outline" size={14} color="#CCAA00" />
                <Text style={styles.discountBadgeText}>{t(item.discountBadge)}</Text>
              </View>
            )}

            <View style={[styles.addressRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <Ionicons name="navigate-outline" size={16} color={COLORS.textSecondary} />
              <Text style={[styles.addressText, { textAlign: isRTL ? "right" : "left" }]}>
                {item.address}
              </Text>
            </View>

            {/* Actions: Maps & Call */}
            <View style={[styles.cardActions, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <TouchableOpacity
                onPress={() => openMap(item.address)}
                style={[styles.actionBtn, { backgroundColor: COLORS.primary }]}
              >
                <Ionicons name="map-outline" size={16} color="#fff" />
                <Text style={styles.actionBtnText}>
                  {t("communityMap.openInMaps")}
                </Text>
              </TouchableOpacity>

              {item.phone && (
                <TouchableOpacity
                  onPress={() => Linking.openURL(`tel:${item.phone}`)}
                  style={[styles.actionBtn, { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border }]}
                >
                  <Ionicons name="call-outline" size={16} color={COLORS.text} />
                  <Text style={[styles.actionBtnText, { color: COLORS.text }]}>
                    {t("communityMap.callAction")}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  banner: {
    backgroundColor: "#082F49",
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#0284C740",
    padding: 18,
    gap: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#0284C720",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    color: "#38BDF8",
    fontSize: 11,
    fontWeight: "bold",
  },
  title: {
    fontSize: 19,
    fontWeight: "bold",
    color: "#fff",
  },
  subtitle: {
    fontSize: 13,
    color: "#BAE6FD",
    lineHeight: 18,
  },
  searchBar: {
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    fontSize: 14,
    color: COLORS.text,
  },
  provinceRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    color: COLORS.text,
  },
  chipTextSelected: {
    color: "#fff",
    fontWeight: "bold",
  },
  listContainer: {
    gap: 12,
  },
  locationCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  cardTop: {
    alignItems: "center",
  },
  iconBg: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },
  locName: {
    fontSize: 15,
    fontWeight: "bold",
    color: COLORS.text,
  },
  locCategory: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  discountBadge: {
    alignItems: "center",
    gap: 6,
    backgroundColor: "#CCAA0015",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  discountBadgeText: {
    color: "#CCAA00",
    fontSize: 11,
    fontWeight: "bold",
  },
  addressRow: {
    alignItems: "center",
    gap: 6,
  },
  addressText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  cardActions: {
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
  actionBtnText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "bold",
  },
});

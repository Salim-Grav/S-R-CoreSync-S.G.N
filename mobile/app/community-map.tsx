import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Linking, StyleSheet, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";
import { useI18n } from "../lib/i18n-context";
import { apiFetch } from "../lib/api";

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
  const { t, isRTL } = useI18n();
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
        {PROVINCES.map((p) => {
          const isSelected = p === selectedProvince;
          const liveCount =
            p === "communityMap.provinceAll"
              ? provinceStats?.total
              : provinceStats?.byName?.[p];
          return (
            <TouchableOpacity
              key={p}
              onPress={() => setSelectedProvince(p)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                {t(p)}
                {typeof liveCount === "number" ? ` (${liveCount})` : ""}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Live Province Member Stats Summary */}
      {provinceStats && (
        <View style={{ backgroundColor: COLORS.card, borderRadius: 12, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: COLORS.border }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.text, textAlign: isRTL ? "right" : "left" }}>
            {selectedProvince === "communityMap.provinceAll"
              ? `${t("provinceMap.totalRegisteredLabel")} ${provinceStats.total} ${t("provinceMap.memberUnit")}`
              : `${t("provinceMap.selectedProvinceLabel")} ${selectedProvince} | ${t("provinceMap.totalRegisteredLabel")} ${provinceStats.byName[selectedProvince] ?? 0} ${t("provinceMap.memberUnit")}`}
          </Text>
        </View>
      )}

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

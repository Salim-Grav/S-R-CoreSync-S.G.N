import { Tabs, useRouter } from "expo-router";
import { COLORS } from "../../constants/colors";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../../lib/i18n-context";
import { TouchableOpacity, View, Text, StatusBar } from "react-native";
import { useEffect, useMemo } from "react";

export default function TabLayout() {
  const { t, isRTL } = useI18n();
  const router = useRouter();

  const tabs = useMemo(
    () => [
      {
        name: "index" as const,
        label: t("tabs.news"),
        icon: "newspaper-outline",
        color: COLORS.primary,
      },
      {
        name: "favorites" as const,
        label: t("tabs.favorites"),
        icon: "heart-outline",
        color: COLORS.primary,
      },
      {
        name: "events" as const,
        label: t("tabs.events"),
        icon: "calendar-outline",
        color: COLORS.primary,
      },
      {
        name: "messages" as const,
        label: t("tabs.messages"),
        icon: "chatbubble-ellipses-outline",
        color: COLORS.primary,
      },
      {
        name: "profile" as const,
        label: t("tabs.profile"),
        icon: "person-outline",
        color: COLORS.primary,
      },
    ],
    [t]
  );

  const screenOptions = useMemo(() => ({
    headerStyle: { backgroundColor: COLORS.primary },
    headerTintColor: "#fff",
    headerTitleStyle: { fontWeight: "bold" as const, fontFamily: "Almarai-Regular" as const },
    headerRight: () => (
      <TouchableOpacity
        onPress={() => router.push("/notifications")}
        style={isRTL ? { marginLeft: 16 } : { marginRight: 16 }}
      >
        <Ionicons name="notifications-outline" size={23} color="#fff" />
      </TouchableOpacity>
    ),
    tabBarStyle: {
      backgroundColor: COLORS.card,
      borderTopColor: COLORS.border,
      elevation: 8,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      paddingBottom: 8,
    },
    tabBarActiveTintColor: COLORS.primary,
    tabBarInactiveTintColor: COLORS.textSecondary,
    tabBarLabelStyle: {
      fontSize: 11,
      fontWeight: "700" as const,
      fontFamily: "Almarai-Bold" as const,
    },
    tabBarShowLabel: true,
    tabBarShowIcon: true,
    tabBarItemStyle: {
      paddingVertical: 6,
      paddingHorizontal: 4,
      justifyContent: "center" as const,
      alignItems: "center" as const,
    },
    tabBarActiveBackgroundColor: COLORS.accent,
    tabBarInactiveBackgroundColor: "transparent",
    tabBarPressedColor: COLORS.primaryDark,
  }), [t, isRTL]);

  return (
    <Tabs
      screenOptions={screenOptions}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.label,
            tabBarLabel: tab.label,
            tabBarIcon: ({ color, size, focused }: { color: string; size: number; focused: boolean }) => (
              <Ionicons
                name={tab.icon as any}
                size={size}
                color={focused ? COLORS.primary : COLORS.textSecondary}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { COLORS } from "../constants/colors";
import { useI18n } from "../lib/i18n-context";

const ITEMS = {
  ar: [
    {
      tag: "قالب ٠١ — رئيسية",
      title: "واجهة المنظمة التعريفية",
      desc: "عرض الرسالة، الرؤية، عدّادات الأثر، والفعاليات القادمة.",
      route: "/board",
      barWidth: "40%" as const,
      barColor: "#c8a84e",
      widths: ["100%", "75%", "50%"] as const,
    },
    {
      tag: "قالب ٠٢ — بوابة",
      title: "العضوية والمتطوعين",
      desc: "نماذج تسجيل الأعضاء، توزيع اللجان، ومتابعة التطوع.",
      route: "/volunteer",
      barWidth: "33%" as const,
      barColor: "#1a5632",
      widths: ["85%", "60%", "50%"] as const,
    },
    {
      tag: "قالب ٠٣ — حوكمة",
      title: "التقارير والشفافية",
      desc: "أرشفة التقارير السنوية واللوائح الداخلية بوضوح.",
      route: "/vault",
      barWidth: "60%" as const,
      barColor: "#c8a84e",
      widths: ["92%", "78%", "50%"] as const,
    },
  ],
  en: [
    {
      tag: "Template 01 — Overview",
      title: "Organization Landing",
      desc: "Mission, vision, impact counters, and upcoming events.",
      route: "/board",
      barWidth: "40%" as const,
      barColor: "#c8a84e",
      widths: ["100%", "75%", "50%"] as const,
    },
    {
      tag: "Template 02 — Portal",
      title: "Membership & Volunteers",
      desc: "Member registration, committees, and volunteer tracking.",
      route: "/volunteer",
      barWidth: "33%" as const,
      barColor: "#1a5632",
      widths: ["85%", "60%", "50%"] as const,
    },
    {
      tag: "Template 03 — Governance",
      title: "Reports & Transparency",
      desc: "Annual reports and internal bylaws for members and donors.",
      route: "/vault",
      barWidth: "60%" as const,
      barColor: "#c8a84e",
      widths: ["92%", "78%", "50%"] as const,
    },
  ],
  nl: [
    {
      tag: "Sjabloon 01 — Overzicht",
      title: "Organisatiepagina",
      desc: "Missie, visie, impactcijfers en komende evenementen.",
      route: "/board",
      barWidth: "40%" as const,
      barColor: "#c8a84e",
      widths: ["100%", "75%", "50%"] as const,
    },
    {
      tag: "Sjabloon 02 — Portaal",
      title: "Lidmaatschap & Vrijwilligers",
      desc: "Registratie, commissies en vrijwilligersuren.",
      route: "/volunteer",
      barWidth: "33%" as const,
      barColor: "#1a5632",
      widths: ["85%", "60%", "50%"] as const,
    },
    {
      tag: "Sjabloon 03 — Governance",
      title: "Rapporten & Transparantie",
      desc: "Jaarverslagen en statuten voor leden en donateurs.",
      route: "/vault",
      barWidth: "60%" as const,
      barColor: "#c8a84e",
      widths: ["92%", "78%", "50%"] as const,
    },
  ],
};

const HEADINGS = {
  ar: {
    title: "معرض القوالب المؤسسية الجاهزة",
    subtitle: "نماذج موحّدة بنفس الهوية (الأخضر الزمردي والذهبي).",
  },
  en: {
    title: "Institutional Templates Showcase",
    subtitle: "Unified emerald & gold layouts across community platforms.",
  },
  nl: {
    title: "Institutionele Sjablonen",
    subtitle: "Uniforme smaragdgroene en gouden indelingen.",
  },
};

export function TemplatesShowcase() {
  const router = useRouter();
  const { locale, isRTL } = useI18n();
  const lang = (locale === "en" || locale === "nl" ? locale : "ar") as "ar" | "en" | "nl";
  const items = ITEMS[lang];
  const heading = HEADINGS[lang];

  return (
    <View style={{ marginVertical: 16, paddingHorizontal: 16 }}>
      <Text
        style={{
          fontSize: 18,
          fontWeight: "bold",
          color: COLORS.primary,
          textAlign: isRTL ? "right" : "left",
          marginBottom: 4,
        }}
      >
        {heading.title}
      </Text>
      <Text
        style={{
          fontSize: 12,
          color: COLORS.textSecondary,
          textAlign: isRTL ? "right" : "left",
          marginBottom: 12,
        }}
      >
        {heading.subtitle}
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12 }}
      >
        {items.map((item) => (
          <TouchableOpacity
            key={item.tag}
            onPress={() => router.push(item.route as any)}
            style={{
              width: 240,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: "rgba(200, 168, 78, 0.35)",
              backgroundColor: COLORS.card,
              overflow: "hidden",
            }}
          >
            {/* شريط المعاينة الشبكية */}
            <View
              style={{
                height: 86,
                padding: 12,
                justifyContent: "space-between",
                backgroundColor: "rgba(26, 86, 50, 0.14)",
                borderBottomWidth: 1,
                borderBottomColor: "rgba(200, 168, 78, 0.2)",
              }}
            >
              <View
                style={{
                  height: 7,
                  width: item.barWidth,
                  borderRadius: 99,
                  backgroundColor: item.barColor,
                  alignSelf: isRTL ? "flex-end" : "flex-start",
                }}
              />
              <View style={{ gap: 6 }}>
                <View
                  style={{
                    height: 8,
                    width: item.widths[0],
                    borderRadius: 6,
                    backgroundColor: "rgba(150, 160, 155, 0.28)",
                    alignSelf: isRTL ? "flex-end" : "flex-start",
                  }}
                />
                <View
                  style={{
                    height: 8,
                    width: item.widths[1],
                    borderRadius: 6,
                    backgroundColor: "rgba(150, 160, 155, 0.22)",
                    alignSelf: isRTL ? "flex-end" : "flex-start",
                  }}
                />
                <View
                  style={{
                    height: 8,
                    width: item.widths[2],
                    borderRadius: 6,
                    backgroundColor: "rgba(34, 197, 94, 0.22)",
                    borderWidth: 1,
                    borderColor: "rgba(34, 197, 94, 0.55)",
                    alignSelf: isRTL ? "flex-end" : "flex-start",
                  }}
                />
              </View>
            </View>

            <View style={{ padding: 14 }}>
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "bold",
                  color: "#c8a84e",
                  textAlign: isRTL ? "right" : "left",
                  marginBottom: 6,
                }}
              >
                {item.tag}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "bold",
                  color: COLORS.text,
                  textAlign: isRTL ? "right" : "left",
                  marginBottom: 4,
                }}
              >
                {item.title}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: COLORS.textSecondary,
                  textAlign: isRTL ? "right" : "left",
                }}
              >
                {item.desc}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

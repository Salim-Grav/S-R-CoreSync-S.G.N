import { Appearance } from "react-native";

const LIGHT = {
  primary: "#1a5632",
  primaryDark: "#0f3d23",
  accent: "#c8a84e",
  accentDark: "#b8973f",
  background: "#f8fafc",
  card: "#ffffff",
  text: "#1a1a2e",
  textSecondary: "#64748b",
  border: "#e2e8f0",
  error: "#dc2626",
  success: "#16a34a",
  warning: "#d97706",
  textWhite: "#ffffff",
  textWhiteMuted: "#ffffffc2",
  shadow: "rgba(0, 0, 0, 0.1)",
  overlay: "rgba(0, 0, 0, 0.5)",
};

const DARK = {
  primary: "#1a5632",
  primaryDark: "#0f3d23",
  accent: "#D4AF37",
  accentDark: "#b8973f",
  background: "#141615",
  card: "#1E2220",
  text: "#F3F4F2",
  textSecondary: "#C2C9C5",
  border: "#2C3330",
  error: "#ef4444",
  success: "#16a34a",
  warning: "#fbbf24",
  textWhite: "#ffffff",
  textWhiteMuted: "#ffffffc2",
  shadow: "rgba(0, 0, 0, 0.3)",
  overlay: "rgba(0, 0, 0, 0.7)",
};

export const LIGHT_THEME = LIGHT;
export const DARK_THEME = DARK;

export const COLORS = new Proxy(LIGHT, {
  get(target, prop) {
    const isDark = Appearance.getColorScheme() === "dark";
    const theme = isDark ? DARK : LIGHT;
    return theme[prop as keyof typeof LIGHT] ?? target[prop as keyof typeof LIGHT];
  }
});

import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch } from "./api";

const FAVORITES_KEY = "favorites_sync";

export async function getNews(
  page: number = 1,
  category?: string,
  locale: string = "ar",
  newsCategory?: "community" | "syria" | "partner_general"
): Promise<any> {
  const params = new URLSearchParams({ limit: "20", offset: String((page - 1) * 20), locale });
  if (category) params.set("category", category);
  if (newsCategory) params.set("newsCategory", newsCategory);
  return apiFetch(`/news?${params}`);
}

export async function getNewsDetail(slug: string, locale: string = "ar"): Promise<any> {
  // 🔒 نُمرّر اللغة: بدونها يرجع الـ API النسخة العربية دائماً، فيقرأ
  // المستخدم الهولندي/الإنجليزي نصاً عربياً (خرق لقاعدة العزل اللغوي).
  const params = new URLSearchParams({ slug });
  if (locale) params.set("locale", locale);
  return apiFetch(`/news?${params}`);
}

export async function getFavorites(): Promise<any[]> {
  return apiFetch("/mobile/favorites");
}

export async function addFavorite(postId: string): Promise<void> {
  await apiFetch("/mobile/favorites", {
    method: "POST",
    body: JSON.stringify({ postId }),
  });
}

export async function removeFavorite(postId: string): Promise<void> {
  await apiFetch("/mobile/favorites", {
    method: "DELETE",
    body: JSON.stringify({ postId }),
  });
}

export async function registerPushToken(token: string): Promise<void> {
  await apiFetch("/mobile/notifications/register", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

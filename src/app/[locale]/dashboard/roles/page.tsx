import { redirect } from "next/navigation";

export default async function LegacyRolesRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const prefix = locale === "ar" ? "" : `/${locale}`;
  redirect(`${prefix}/dashboard/v2/users`);
}

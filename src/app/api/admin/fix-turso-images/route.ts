import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@libsql/client";
import { verifyAdminSecret } from "@/lib/admin-secret";
import { getApiMessage } from "@/lib/api-messages";

export const dynamic = "force-dynamic";

function tReq(_req: Request, key: string, vars?: Record<string, string>) {
  return getApiMessage("ar", key, vars);
}

export async function GET(req: NextRequest) {
  const denied = verifyAdminSecret(req);
  if (denied) return denied;

  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!tursoUrl || !tursoToken || tursoUrl.includes("mydb-user")) {
    return NextResponse.json({ error: tReq(req, "api.tursoNotConfigured") }, { status: 400 });
  }

  try {
    const cleanUrl = tursoUrl.replace(/^["']|["']$/g, "").trim();
    const cleanToken = tursoToken.replace(/^["']|["']$/g, "").trim();
    const client = createClient({ url: cleanUrl, authToken: cleanToken });

    // تنظيف لمرة واحدة: الصور العامة (Unsplash) التي كتبها الإصدار القديم
    // من هذا المسار تُزال ليُعاد جلب صورة المقال الحقيقية عند المزامنة.
    // لم نعد نكتب صوراً حسب التصنيف لأنها كانت تظهر خطأً لعشرات المقالات.
    const result = await client.execute({
      sql: 'UPDATE "Post" SET image = NULL WHERE image LIKE \'https://images.unsplash.com/%\'',
    });

    client.close();

    return NextResponse.json({
      success: true,
      cleanedPosts: result.rowsAffected,
      message: tReq(req, "api.imagesCleaned", { count: String(result.rowsAffected) }),
    });
  } catch (error: unknown) {
    return NextResponse.json({ error: tReq(req, "api.internalError") }, { status: 500 });
  }
}

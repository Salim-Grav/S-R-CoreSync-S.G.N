import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { getCachedProvinceStats } from "@/lib/province-stats-cache";

export async function GET() {
  try {
    const data = await getCachedProvinceStats();

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
    });
  } catch (err) {
    logger.error("API/public/province-stats", "error:", err);
    return NextResponse.json(
      { total: 0, provinceData: [] },
      { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } }
    );
  }
}

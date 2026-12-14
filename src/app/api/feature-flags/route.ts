import { NextResponse } from "next/server";
import { getFeatureFlagsSnapshot } from "@/lib/feature-flags";

export async function GET() {
  const flags = await getFeatureFlagsSnapshot();
  return NextResponse.json(
    { flags },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get("title") || "Syrian Community in the Netherlands").slice(0, 140);
  const category = (searchParams.get("category") || "SGN News").slice(0, 40);
  const locale = searchParams.get("locale") || "ar";
  const isRtl = locale === "ar";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "88px",
          background: "linear-gradient(135deg, #0b2d1a 0%, #1a5632 55%, #0f3d23 100%)",
          color: "#ffffff",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: isRtl ? "flex-end" : "flex-start",
            alignItems: "center",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "rgba(200, 168, 78, 0.2)",
              border: "2px solid #c8a84e",
              borderRadius: "999px",
              padding: "12px 32px",
              color: "#e2c77c",
              fontSize: "30px",
              fontWeight: 700,
            }}
          >
            {category}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: isRtl ? "flex-end" : "flex-start",
            textAlign: isRtl ? "right" : "left",
            gap: "24px",
            maxWidth: "1520px",
            alignSelf: isRtl ? "flex-end" : "flex-start",
          }}
        >
          <div
            style={{
              fontSize: "68px",
              fontWeight: 800,
              lineHeight: 1.25,
              color: "#ffffff",
            }}
          >
            {title}
          </div>
          <div
            style={{
              width: "140px",
              height: "8px",
              borderRadius: "999px",
              background: "#c8a84e",
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            color: "rgba(255,255,255,0.75)",
            fontSize: "28px",
            fontWeight: 600,
          }}
        >
          <span>www.sy-nl.com</span>
          <span style={{ color: "#e2c77c", fontWeight: 800 }}>SGN</span>
        </div>
      </div>
    ),
    {
      width: 1920,
      height: 1080,
    }
  );
}

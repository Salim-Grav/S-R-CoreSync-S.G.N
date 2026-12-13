import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { requireAuthorize } from "@/lib/auth-helpers"
import { runSync, DEFAULT_SOURCES } from "@/lib/sync"
import { resolveFacebookPageToken, saveFacebookPageToken } from "@/lib/facebook-token"
import { getApiMessage } from "@/lib/api-messages"

function fbMsg(req: Request, key: string, vars?: Record<string, string>) {
  const locale = (req as any).cookies?.get?.('NEXT_LOCALE')?.value || 'ar';
  return getApiMessage(locale, `sync.facebook.${key}`, vars);
}

const FACEBOOK_SOURCE = {
  name: "facebook-sgn",
  type: "facebook" as const,
  url: "https://www.facebook.com/DeSyrischeGemeenschapInNederland",
  enabled: true,
  category: "أخبار الجالية",
  since: "2026-05-14",
}

export async function GET(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "settings.view"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const pageId = process.env.FACEBOOK_PAGE_ID || process.env.FACEBOOK_PAGE_SLUG || "DeSyrischeGemeenschapInNederland"
  const token = await resolveFacebookPageToken()
  const pageSlug = process.env.FACEBOOK_PAGE_SLUG || "DeSyrischeGemeenschapInNederland"
  const appId = process.env.FACEBOOK_CLIENT_ID || "1490681598681536"
  let tokenValid = false
  let hasPageAccess = false
  let tokenScopes: string[] = []
  let errorMsg = ""

  if (token) {
    try {
      const debugRes = await fetch(
        `https://graph.facebook.com/v19.0/debug_token?input_token=${token}&access_token=${token}`
      )
      const debug = await debugRes.json()
      if (debug.data?.is_valid) {
        tokenValid = true
        tokenScopes = debug.data?.scopes || []
        hasPageAccess = tokenScopes.includes("pages_read_engagement") || tokenScopes.includes("pages_show_list") || tokenScopes.includes("read_insights")
      } else {
        errorMsg = debug.data?.error?.message || fbMsg(req, 'tokenInvalid')
      }
    } catch (e) {
      errorMsg = fbMsg(req, 'tokenCheckFailed')
    }
  }

  // المسار الآمن الوحيد: تدفق OAuth بـ code + state يتحقق منه في callback،
  // وينتهي إلى /dashboard/v2/facebook-sync. لا نستخدم تدفق token في الـ fragment.
  const authUrl = "/api/auth/facebook-page"

  return NextResponse.json({ configured: !!(pageId && token), pageId: pageId || null, pageSlug, tokenValid, hasPageAccess, tokenScopes, errorMsg, authUrl, appId })
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || !(await requireAuthorize(session.user.id, "settings.edit"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const action = body.action as string

  if (action === "set_token") {
    const { token } = body
    if (!token) return NextResponse.json({ error: fbMsg(req, 'tokenRequired') }, { status: 400 })
    const debugRes = await fetch(`https://graph.facebook.com/v19.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`)
    const debug = await debugRes.json()
    if (!debug.data?.is_valid) {
      return NextResponse.json({ error: debug.data?.error?.message || fbMsg(req, 'tokenInvalid') }, { status: 400 })
    }
    await saveFacebookPageToken(token)
    return NextResponse.json({ success: true, message: fbMsg(req, 'tokenValidMessage'), scopes: debug.data?.scopes || [], userId: debug.data?.user_id })
  }

  if (action === "sync") {
    try {
      const fbDefault = DEFAULT_SOURCES.find((s) => s.name === "facebook-sgn") || FACEBOOK_SOURCE
      const source = { ...fbDefault }
      if (body.since) {
        source.since = body.since
      }
      const results = await runSync([source], {
        limit: typeof body.limit === "number" ? body.limit : 25,
      })
      const r = results[0]
      return NextResponse.json({
        success: r.success,
        message: fbMsg(req, 'imported', { count: String(r.new) }),
        fetched: r.fetched,
        new: r.new,
        updated: r.updated,
        skipped: r.skipped,
        errors: r.errors.slice(0, 5),
      })
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
    }
  }

  return NextResponse.json({ error: fbMsg(req, 'unknownAction') }, { status: 400 })
}

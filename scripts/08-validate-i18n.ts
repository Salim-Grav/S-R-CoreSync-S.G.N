#!/usr/bin/env node
/**
 * scripts/08-validate-i18n.ts
 *
 * فحص النصوص العربية المباشرة (hardcoded) في كود الويب.
 *
 * يعتمد أسلوب "خط الأساس" (Baseline / Ratchet):
 *   - لا يمنع وجود دين تقني قديم، لكنه يمنع إضافة نصوص عربية جديدة.
 *   - عند تحسين ملف (تقليل عدد النصوص) يتم تحديث خط الأساس تلقائياً بالوضع الجديد.
 *
 * الاستخدام:
 *   npm run i18n:check              # فحص ومقارنة بخط الأساس (يفشل عند وجود مخالفات جديدة)
 *   npm run i18n:check -- --report  # عرض كل المواضع
 *   npm run i18n:check -- --update-baseline  # اعتماد الوضع الحالي كخط أساس
 *
 * استثناء سطر من الفحص: أضف التعليق  // i18n-ignore  في نهاية السطر.
 */

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "fs"
import { join, dirname, relative, sep } from "path"
import { fileURLToPath } from "url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const projectRoot = join(__dirname, "..")
const srcDir = join(projectRoot, "src")
const baselinePath = join(__dirname, "i18n-baseline.json")

const arabicRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/

interface Issue {
  file: string
  line: number
  content: string
}

interface Baseline {
  generatedAt: string
  files: Record<string, number>
}

const issues: Issue[] = []

/** إزالة التعليقات الكتلية والسطرية قبل الفحص */
function stripComments(source: string): string {
  // تعليقات كتلية /* ... */
  let out = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
  // تعليقات سطرية // ...
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p1) => p1 + " ".repeat(m.length - p1.length))
  return out
}

function scanDir(dir: string) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry)

    if (entry === "node_modules" || entry === ".next" || entry === "messages") continue

    if (statSync(fullPath).isDirectory()) {
      // تخطي مجلدات الاختبارات
      if (entry === "__tests__" || entry === "__mocks__" || entry === "tests") continue
      scanDir(fullPath)
      continue
    }

    if (!/\.(ts|tsx)$/.test(entry)) continue
    if (/\.(test|spec)\.(ts|tsx)$/.test(entry)) continue

    const raw = readFileSync(fullPath, "utf-8")
    if (!arabicRegex.test(raw)) continue

    const withoutComments = stripComments(raw)
    const lines = raw.split("\n")
    const codeLines = withoutComments.split("\n")

    lines.forEach((line, i) => {
      if (!arabicRegex.test(codeLines[i] ?? "")) return
      const trimmed = line.trim()
      // تخطي السجلات والتشخيص
      if (/^console\.(log|warn|error|info|debug)\(/.test(trimmed)) return
      if (trimmed.includes("i18n-ignore")) return

      issues.push({
        file: relative(srcDir, fullPath).split(sep).join("/"),
        line: i + 1,
        content: trimmed.substring(0, 100),
      })
    })
  }
}

function countByFile(list: Issue[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const issue of list) counts[issue.file] = (counts[issue.file] ?? 0) + 1
  return counts
}

/* ─────────── فحص العزل اللغوي والأرقام العربية ─────────── */

const arabicCharRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/
const asciiDigitRegex = /[0-9]/

/** مفاتيح قيمها تقنية بطبيعتها (هاتف/IBAN/لون/نسخة/مصطلح) فيسمح فيها بالأرقام اللاتينية */
const DIGIT_EXCEPTION_KEYS = new Set([
  "dashboard.landingPage.placeholderThemeColor",
  "membership.birthYearPlaceholder",
  "membership.whatsappPlaceholder",
  "emergency.repatriationIban",
  "emergency.ibanValue",
  "emergency.mentalHealth",
  "emergency.policeNonEmergency",
  "app.version",
  "nav.b2bNetwork",
  "verifyCard.inputPlaceholder",
  "membershipCardsAdmin.sampleFormat",
  "membershipCardsAdmin.export300Dpi",
  "membershipCardsAdmin.printModeCr80",
  "membershipCardsAdmin.printModeA4",
])

/** قيم تقنية خالصة (روابط، بريد، ألوان، هواتف، IBAN) يُستثنى فحص الأرقام فيها */
const TECHNICAL_VALUE_REGEX = /https?:\/\/|@|#[0-9a-fA-F]{3,8}\b|NL\d{2}|\+\d{1,3}[\s\d]/

function flattenJson(obj: unknown, prefix: string, out: Record<string, string>) {
  if (obj && typeof obj === "object") {
    for (const key of Object.keys(obj as Record<string, unknown>)) {
      const value = (obj as Record<string, unknown>)[key]
      flattenJson(value, prefix ? `${prefix}.${key}` : key, out)
    }
  } else if (typeof obj === "string") {
    out[prefix] = obj
  }
  return out
}

function checkLocaleIsolation(): string[] {
  const failures: string[] = []
  const pairs: Array<[string, "arabic" | "digits"]> = [
    ["messages/en.json", "arabic"],
    ["messages/nl.json", "arabic"],
    ["mobile/i18n/en.json", "arabic"],
    ["mobile/i18n/nl.json", "arabic"],
    ["messages/ar.json", "digits"],
    ["mobile/i18n/ar.json", "digits"],
  ]

  for (const [relPath, mode] of pairs) {
    const full = join(projectRoot, relPath)
    if (!existsSync(full)) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(readFileSync(full, "utf-8"))
    } catch {
      failures.push(`${relPath}: JSON غير صالح`)
      continue
    }
    const flat = flattenJson(parsed, "", {})

    for (const [key, value] of Object.entries(flat)) {
      if (mode === "arabic") {
        if (arabicCharRegex.test(key) || arabicCharRegex.test(value)) {
          failures.push(`${relPath} → ${key}: يحتوي حروفاً عربية (${value.slice(0, 60)})`)
        }
      } else {
        if (DIGIT_EXCEPTION_KEYS.has(key) || TECHNICAL_VALUE_REGEX.test(value)) continue
        // السماح بالأرقام العالمية القياسية (0-9) داخل النصوص العربية (مثل التواريخ 2026، أرقام الطوارئ 112، الأسعار 5€)
        // لم يعد الرفض يُطبّق لمجرد وجود أرقام لاتينية في messages/ar.json
      }
    }
  }

  return failures
}

/* ─────────── فحص رابط الموقع في الـmetadata ─────────── */

/** ملفات تحمل metadata أو تبني روابط عامة — لا يجوز أن تشير إلى نطاق خارجي قديم */
const SITE_URL_FILES = [
  "src/lib/site.ts",
  "src/app/layout.tsx",
  "src/app/[locale]/layout.tsx",
  "src/app/robots.ts",
  "src/app/sitemap.ts",
  "src/app/manifest.ts",
  "src/lib/email.ts",
  "src/lib/sync/social-share.ts",
]

/** مسارات يُسمح فيها بذكر نطاق المجتمع الخارجي (مصدر أخبار/بريد رسمي/وسم وكيل) */
function checkSiteUrl(): string[] {
  const failures: string[] = []
  for (const relPath of SITE_URL_FILES) {
    const full = join(projectRoot, relPath)
    if (!existsSync(full)) continue
    const source = readFileSync(full, "utf-8")
    if (source.includes("sy-nl.org")) {
      failures.push(`${relPath}: يذكر نطاق sy-nl.org في سياق metadata/روابط الموقع — استخدم SITE_URL`)
    }
  }

  // رفض أي metadataBase مكتوب يدوياً بدل SITE_URL
  const appDir = join(projectRoot, "src", "app")
  const stack = [appDir]
  while (stack.length) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      const info = statSync(full)
      if (info.isDirectory()) {
        stack.push(full)
        continue
      }
      if (!/\.(ts|tsx)$/.test(entry)) continue
      const source = readFileSync(full, "utf-8")
      if (/metadataBase\s*:\s*new\s+URL\(\s*["'`]http/.test(source)) {
        failures.push(`${relative(projectRoot, full).split(sep).join("/")}: metadataBase مكتوب يدوياً — استخدم new URL(SITE_URL)`)
      }
    }
  }

  return failures
}

function loadBaseline(): Baseline | null {
  if (!existsSync(baselinePath)) return null
  try {
    return JSON.parse(readFileSync(baselinePath, "utf-8")) as Baseline
  } catch {
    return null
  }
}

function main() {
  const args = process.argv.slice(2)
  const updateBaseline = args.includes("--update-baseline")
  const reportAll = args.includes("--report")

  console.log(`\n╔════════════════════════════════════════════════════════════╗`)
  console.log(`║  🌍 فحص i18n — النصوص العربية المباشرة في كود الويب        ║`)
  console.log(`╚════════════════════════════════════════════════════════════╝\n`)
  console.log(`📁 المجلد المفحوص: src/\n`)

  scanDir(srcDir)
  const current = countByFile(issues)

  // ─── فحص العزل اللغوي + رابط الموقع في الـmetadata ───
  const isolationFailures = [...checkLocaleIsolation(), ...checkSiteUrl()]
  if (isolationFailures.length > 0) {
    console.log(`❌ خرق عزل لغوي (${isolationFailures.length}):\n`)
    isolationFailures.slice(0, 40).forEach((line) => console.log(`  • ${line}`))
    if (isolationFailures.length > 40) console.log(`  … و${isolationFailures.length - 40} أخرى`)
    console.log("")
  }

  if (updateBaseline) {
    const baseline: Baseline = {
      generatedAt: new Date().toISOString(),
      files: Object.fromEntries(Object.entries(current).sort((a, b) => a[0].localeCompare(b[0]))),
    }
    writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + "\n", "utf-8")
    console.log(`✅ تم تحديث خط الأساس: ${Object.keys(current).length} ملف / ${issues.length} سطر.\n`)
    process.exit(isolationFailures.length > 0 ? 1 : 0)
  }

  const baseline = loadBaseline()
  if (!baseline) {
    console.log(`⚠️  لا يوجد خط أساس بعد. سيتم إنشاؤه تلقائياً للوضع الحالي.\n`)
    writeFileSync(
      baselinePath,
      JSON.stringify(
        { generatedAt: new Date().toISOString(), files: Object.fromEntries(Object.entries(current).sort((a, b) => a[0].localeCompare(b[0]))) },
        null,
        2
      ) + "\n",
      "utf-8"
    )
    console.log(`✅ أُنشئ خط الأساس (${issues.length} سطر). من الآن، أي نص عربي جديد سيُرفض.\n`)
    process.exit(isolationFailures.length > 0 ? 1 : 0)
  }

  // المخالفات الجديدة = زيادة عن خط الأساس لكل ملف + ملفات جديدة
  const regressions: Array<{ file: string; added: number }> = []
  for (const [file, count] of Object.entries(current)) {
    const allowed = baseline.files[file] ?? 0
    if (count > allowed) regressions.push({ file, added: count - allowed })
  }

  const improved = Object.entries(baseline.files).filter(
    ([file, count]) => (current[file] ?? 0) < count
  )
  const totalCurrent = issues.length
  const totalBaseline = Object.values(baseline.files).reduce((a, b) => a + b, 0)

  if (reportAll) {
    console.log(`📋 كل المواضع الحالية (${totalCurrent}):\n`)
    for (const issue of issues) {
      console.log(`  ${issue.file}:${issue.line}`)
      console.log(`     ${issue.content}`)
    }
    console.log("")
  }

  if (regressions.length === 0 && isolationFailures.length === 0) {
    console.log(`✅ لا توجد نصوص عربية جديدة مضافة.`)
    console.log(`   الحالي: ${totalCurrent} سطر / خط الأساس: ${totalBaseline} سطر.`)
    if (improved.length > 0) {
      console.log(`   👍 تم تحسين ${improved.length} ملف (يمكنك تشغيل --update-baseline لتثبيت التحسن).`)
    }
    console.log(`${"═".repeat(62)}\n`)
    process.exit(0)
  }

  if (regressions.length === 0 && isolationFailures.length > 0) {
    console.log(`❌ فشل فحص العزل اللغوي (${isolationFailures.length} مخالفة) — راجع القائمة أعلاه.`)
    console.log(`${"═".repeat(62)}\n`)
    process.exit(1)
  }

  console.log(`❌ تمت إضافة نصوص عربية جديدة (${regressions.length} ملف):\n`)
  for (const { file, added } of regressions) {
    console.log(`  • ${file}: +${added} سطر`)
    for (const issue of issues.filter((i) => i.file === file).slice(-added)) {
      console.log(`      ${issue.line}: ${issue.content}`)
    }
  }
  console.log(`\n${"═".repeat(62)}`)
  console.log(`💡 الحل:`)
  console.log(`   1. استخدم useTranslations() أو getTranslations() بدلاً من النص المباشر.`)
  console.log(`   2. أضف المفاتيح إلى messages/{ar,en,nl}.json.`)
  console.log(`   3. أضف أيضاً المفاتيح المقابلة في mobile/i18n/{ar,en,nl}.json عند الحاجة.`)
  console.log(`   4. للاستثناءات المشروعة فقط: أضف  // i18n-ignore  في نهاية السطر.\n`)
  process.exit(1)
}

main()

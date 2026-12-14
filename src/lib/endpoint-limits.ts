import { createSharedRateLimiter, type SharedRateLimiter } from "@/lib/rate-limit";

/**
 * حدود المعدل المركزية للمسارات العامة والحساسة (S-03).
 *
 * كل حدود `createSharedRateLimiter` هنا:
 * - تعمل عبر Upstash Redis إن كان مضبوطًا (`REDIS_URL` + `REDIS_TOKEN` أو `UPSTASH_REDIS_REST_*`)،
 *   فتكون العدّادات مشتركة بين كل نسخ Serverless، وإلا فذاكرة محلية لكل نسخة.
 * - `failClosed: true` للمسارات الحساسة للإساءة (subscribe / volunteer / chat send / jobs / directory):
 *   إذا كان Redis مضبوطًا وفشل، تُرفض الطلب بدل السماح به.
 * - `failClosed: false` للقراءات العامة الاستعراضية (ملف مستخدم عام، نتائج استبيان، إحصاءات، أخبار الجوال):
 *   عند فشل Redis تعود للذاكرة المحلية ولا تُسقط الصفحة العامة.
 */

const MINUTE_MS = 60_000;
const TEN_MINUTES_MS = 10 * MINUTE_MS;
export const DAY_MS = 24 * 60 * 60_000;

export const ENDPOINT_RATE_LIMITS = {
  /** POST /api/subscribe — ١٠ طلبات كل ١٠ دقائق لكل IP */
  subscribe: { maxRequests: 10, windowMs: TEN_MINUTES_MS, failClosed: true },
  /** POST /api/volunteer — ٥ طلبات كل ١٠ دقائق لكل IP */
  volunteer: { maxRequests: 5, windowMs: TEN_MINUTES_MS, failClosed: true },
  /** POST /api/volunteer — ٣ طلبات يوميًا لنفس البريد */
  volunteerEmail: { maxRequests: 3, windowMs: DAY_MS, failClosed: true },
  /** POST /api/chat/send — ٣٠ رسالة كل دقيقة لكل مستخدم */
  chatSend: { maxRequests: 30, windowMs: MINUTE_MS, failClosed: true },
  /** POST /api/chat/send — ٣٠٠ رسالة يوميًا لكل مستخدم */
  chatSendDaily: { maxRequests: 300, windowMs: DAY_MS, failClosed: true },
  /** POST /api/jobs — ٣ إعلانات وظائف يوميًا لكل مستخدم */
  jobsCreateDaily: { maxRequests: 3, windowMs: DAY_MS, failClosed: true },
  /** POST /api/jobs — ١٠ إعلانات يوميًا لكل IP */
  jobsCreateIp: { maxRequests: 10, windowMs: DAY_MS, failClosed: true },
  /** GET /api/members/directory — ٦٠ طلبًا كل دقيقة لكل IP */
  directoryRead: { maxRequests: 60, windowMs: MINUTE_MS, failClosed: true },
  /** GET /api/user/[id] — ١٢٠ طلبًا كل دقيقة لكل IP */
  publicUserRead: { maxRequests: 120, windowMs: MINUTE_MS, failClosed: false },
  /** GET /api/surveys/results — ٦٠ طلبًا كل دقيقة لكل IP */
  surveyResults: { maxRequests: 60, windowMs: MINUTE_MS, failClosed: false },
  /** GET /api/stats — ٦٠ طلبًا كل دقيقة لكل IP */
  publicStats: { maxRequests: 60, windowMs: MINUTE_MS, failClosed: false },
  /** GET /api/mobile/news — ١٢٠ طلبًا كل دقيقة لكل IP */
  mobileNews: { maxRequests: 120, windowMs: MINUTE_MS, failClosed: false },
} as const;

export type EndpointLimitName = keyof typeof ENDPOINT_RATE_LIMITS;

function buildLimiter(name: EndpointLimitName): SharedRateLimiter {
  const policy = ENDPOINT_RATE_LIMITS[name];
  return createSharedRateLimiter({
    maxRequests: policy.maxRequests,
    windowMs: policy.windowMs,
    name: `ep-${name}`,
    failClosed: policy.failClosed,
  });
}

export const endpointLimiters: Record<EndpointLimitName, SharedRateLimiter> = {
  subscribe: buildLimiter("subscribe"),
  volunteer: buildLimiter("volunteer"),
  volunteerEmail: buildLimiter("volunteerEmail"),
  chatSend: buildLimiter("chatSend"),
  chatSendDaily: buildLimiter("chatSendDaily"),
  jobsCreateDaily: buildLimiter("jobsCreateDaily"),
  jobsCreateIp: buildLimiter("jobsCreateIp"),
  directoryRead: buildLimiter("directoryRead"),
  publicUserRead: buildLimiter("publicUserRead"),
  surveyResults: buildLimiter("surveyResults"),
  publicStats: buildLimiter("publicStats"),
  mobileNews: buildLimiter("mobileNews"),
};

/**
 * بيانات المؤسسة الرسمية — مصدر واحد للحساب البنكي والبيانات القانونية.
 *
 * 🚨 لماذا؟ كان `/api/donate` يرجّع IBAN وهمياً (`NL13INGB0001234567`) واسم حساب
 * عاماً، بينما `/api/payments/create-checkout` يستخدم الحساب الحقيقي للمؤسسة.
 * أي متبرّع ينسخ الـIBAN من صفحة التبرّع كان يحوّل إلى حساب غير موجود.
 * الآن كل المسارات (تبرّع + دفع + أي عرض لاحق) تقرأ من هنا.
 */

export const ORG_BANK = {
  /** اسم صاحب الحساب كما هو مسجّل في البنك */
  accountName: "Stichting De Syrische Gemeenschap in Nederland",
  iban: "NL90 ABNA 0148 7498 95",
  bic: "ABNANL2A",
  bankName: "ABN AMRO Bank N.V.",
} as const;

export const ORG_LEGAL = {
  name: "Stichting De Syrische Gemeenschap in Nederland",
  kvk: "96718943",
  rsin: "867730286",
  country: "NL",
} as const;

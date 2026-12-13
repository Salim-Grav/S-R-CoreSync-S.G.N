/**
 * Converts Eastern Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits
 * to standard Western digits (0-9) for non-Arabic locales (en/nl).
 */
export function toStandardNumbers(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Formats a Date object or ISO date string into a localized format.
 *
 * For Arabic (ar), it forces Eastern Arabic numerals using "ar-EG-u-nu-arab".
 * For Dutch (nl), it uses "nl-NL".
 * For English (en), it uses "en-US".
 */
export function formatDate(
  date: Date | string | number | undefined | null,
  locale: string,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return "";
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";

  let resolvedLocale = "en-US";
  if (locale === "ar") {
    resolvedLocale = "ar-EG-u-nu-arab";
  } else if (locale === "nl") {
    resolvedLocale = "nl-NL";
  } else if (locale === "en") {
    resolvedLocale = "en-US";
  } else if (locale) {
    resolvedLocale = locale;
  }

  const formatted = d.toLocaleDateString(resolvedLocale, options);
  return locale === "ar" ? formatted : toStandardNumbers(formatted);
}

/**
 * Formats a Date object or ISO date string into a localized time format.
 */
export function formatTime(
  date: Date | string | number | undefined | null,
  locale: string,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return "";
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";

  let resolvedLocale = "en-US";
  if (locale === "ar") {
    resolvedLocale = "ar-EG-u-nu-arab";
  } else if (locale === "nl") {
    resolvedLocale = "nl-NL";
  } else if (locale === "en") {
    resolvedLocale = "en-US";
  } else if (locale) {
    resolvedLocale = locale;
  }

  const formatted = d.toLocaleTimeString(resolvedLocale, options);
  return locale === "ar" ? formatted : toStandardNumbers(formatted);
}

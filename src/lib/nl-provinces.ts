export interface DutchProvinceMeta {
  id: string;
  isoCode: string;
  slug: string;
  ar: string;
  en: string;
  nl: string;
}

export const DUTCH_PROVINCES: readonly DutchProvinceMeta[] = [
  { id: "Zuid-Holland", isoCode: "NL-ZH", slug: "zuid-holland", ar: "جنوب هولندا", en: "South Holland", nl: "Zuid-Holland" }, // i18n-ignore
  { id: "Noord-Holland", isoCode: "NL-NH", slug: "noord-holland", ar: "شمال هولندا", en: "North Holland", nl: "Noord-Holland" }, // i18n-ignore
  { id: "Utrecht", isoCode: "NL-UT", slug: "utrecht", ar: "أوتريخت", en: "Utrecht", nl: "Utrecht" }, // i18n-ignore
  { id: "Gelderland", isoCode: "NL-GE", slug: "gelderland", ar: "خيلدرلاند", en: "Gelderland", nl: "Gelderland" }, // i18n-ignore
  { id: "Noord-Brabant", isoCode: "NL-NB", slug: "noord-brabant", ar: "شمال برابنت", en: "North Brabant", nl: "Noord-Brabant" }, // i18n-ignore
  { id: "Overijssel", isoCode: "NL-OV", slug: "overijssel", ar: "أوفرايسل", en: "Overijssel", nl: "Overijssel" }, // i18n-ignore
  { id: "Flevoland", isoCode: "NL-FL", slug: "flevoland", ar: "فليفولاند", en: "Flevoland", nl: "Flevoland" }, // i18n-ignore
  { id: "Groningen", isoCode: "NL-GR", slug: "groningen", ar: "خرونينغن", en: "Groningen", nl: "Groningen" }, // i18n-ignore
  { id: "Friesland", isoCode: "NL-FR", slug: "friesland", ar: "فريزلاند", en: "Friesland", nl: "Friesland" }, // i18n-ignore
  { id: "Drenthe", isoCode: "NL-DR", slug: "drenthe", ar: "درينته", en: "Drenthe", nl: "Drenthe" }, // i18n-ignore
  { id: "Zeeland", isoCode: "NL-ZE", slug: "zeeland", ar: "زيلاند", en: "Zeeland", nl: "Zeeland" }, // i18n-ignore
  { id: "Limburg", isoCode: "NL-LI", slug: "limburg", ar: "ليمبورخ", en: "Limburg", nl: "Limburg" }, // i18n-ignore
] as const;

const ALIAS_LOOKUP: Record<string, DutchProvinceMeta> = {};
for (const prov of DUTCH_PROVINCES) {
  ALIAS_LOOKUP[prov.id.toLowerCase()] = prov;
  ALIAS_LOOKUP[prov.isoCode.toLowerCase()] = prov;
  ALIAS_LOOKUP[prov.slug.toLowerCase()] = prov;
  ALIAS_LOOKUP[prov.en.toLowerCase()] = prov;
  ALIAS_LOOKUP[prov.nl.toLowerCase()] = prov;
  ALIAS_LOOKUP[prov.ar] = prov;
}

const CITY_HINTS: Record<string, string> = {
  amsterdam: "Noord-Holland",
  haarlem: "Noord-Holland",
  alkmaar: "Noord-Holland",
  zaandam: "Noord-Holland",
  rotterdam: "Zuid-Holland",
  "den haag": "Zuid-Holland",
  "the hague": "Zuid-Holland",
  leiden: "Zuid-Holland",
  delft: "Zuid-Holland",
  dordrecht: "Zuid-Holland",
  eindhoven: "Noord-Brabant",
  tilburg: "Noord-Brabant",
  breda: "Noord-Brabant",
  "den bosch": "Noord-Brabant",
  arnhem: "Gelderland",
  nijmegen: "Gelderland",
  apeldoorn: "Gelderland",
  enschede: "Overijssel",
  zwolle: "Overijssel",
  almere: "Flevoland",
  lelystad: "Flevoland",
  maastricht: "Limburg",
  venlo: "Limburg",
  leeuwarden: "Friesland",
  assen: "Drenthe",
  middelburg: "Zeeland",
};

export function normalizeDutchProvince(raw: string | null | undefined): DutchProvinceMeta | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (ALIAS_LOOKUP[trimmed]) return ALIAS_LOOKUP[trimmed];

  for (const prov of DUTCH_PROVINCES) {
    if (
      trimmed.includes(prov.id.toLowerCase()) ||
      trimmed.includes(prov.en.toLowerCase()) ||
      trimmed.includes(prov.isoCode.toLowerCase()) ||
      raw.includes(prov.ar)
    ) {
      return prov;
    }
  }

  for (const [city, provId] of Object.entries(CITY_HINTS)) {
    if (trimmed.includes(city)) {
      return ALIAS_LOOKUP[provId.toLowerCase()] ?? null;
    }
  }

  return null;
}

export function buildAllTwelveProvinceStats(countsById: Record<string, number>) {
  const byName: Record<string, number> = {};
  const byCode: Record<string, number> = {};

  for (const prov of DUTCH_PROVINCES) {
    const count = Math.max(0, Number(countsById[prov.id] ?? 0) || 0);
    byName[prov.id] = count;
    byCode[prov.isoCode] = count;
  }

  const provinceData = DUTCH_PROVINCES.map((prov) => ({
    name: prov.id,
    isoCode: prov.isoCode,
    count: byName[prov.id],
  })).sort((a, b) => b.count - a.count);

  return { provinceData, byName, byCode };
}

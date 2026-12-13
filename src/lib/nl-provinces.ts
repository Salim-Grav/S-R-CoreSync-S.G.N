export interface DutchProvinceMeta {
  id: string;
  isoCode: string;
  slug: string;
  color: string;
  ar: string;
  en: string;
  nl: string;
  cities: {
    ar: string;
    en: string;
    nl: string;
  };
}

export const DUTCH_PROVINCES: readonly DutchProvinceMeta[] = [
  { id: "Zuid-Holland",  isoCode: "NL-ZH", slug: "zuid-holland",  color: "#f9a8d4", ar: "جنوب هولندا", en: "South Holland", nl: "Zuid-Holland",  cities: { ar: "روتردام، لاهاي، ليدن، دلفت، دوردريخت، خاودا",        en: "Rotterdam, The Hague, Leiden, Delft, Dordrecht, Gouda",       nl: "Rotterdam, Den Haag, Leiden, Delft, Dordrecht, Gouda" } }, // i18n-ignore
  { id: "Noord-Holland", isoCode: "NL-NH", slug: "noord-holland", color: "#fde047", ar: "شمال هولندا", en: "North Holland", nl: "Noord-Holland", cities: { ar: "أمستردام، هارلم، ألكمار، زاندام، هيلفرسوم",         en: "Amsterdam, Haarlem, Alkmaar, Zaandam, Hilversum",             nl: "Amsterdam, Haarlem, Alkmaar, Zaandam, Hilversum" } }, // i18n-ignore
  { id: "Utrecht",       isoCode: "NL-UT", slug: "utrecht",       color: "#bef264", ar: "أوتريخت",     en: "Utrecht",       nl: "Utrecht",       cities: { ar: "أوتريخت، أمرسفورت، زايست، نيواخاين",                 en: "Utrecht, Amersfoort, Zeist, Nieuwegein",                      nl: "Utrecht, Amersfoort, Zeist, Nieuwegein" } }, // i18n-ignore
  { id: "Gelderland",    isoCode: "NL-GE", slug: "gelderland",    color: "#fb923c", ar: "خيلدرلاند",   en: "Gelderland",    nl: "Gelderland",    cities: { ar: "آرنهم، نايميخن، أبلدورن، إيده، زوتفن",              en: "Arnhem, Nijmegen, Apeldoorn, Ede, Zutphen",                   nl: "Arnhem, Nijmegen, Apeldoorn, Ede, Zutphen" } }, // i18n-ignore
  { id: "Noord-Brabant", isoCode: "NL-NB", slug: "noord-brabant", color: "#7dd3fc", ar: "شمال برابنت", en: "North Brabant", nl: "Noord-Brabant", cities: { ar: "إيندهوفن، تيلبورغ، بريدا، دين بوش، هيلموند",        en: "Eindhoven, Tilburg, Breda, Den Bosch, Helmond",               nl: "Eindhoven, Tilburg, Breda, Den Bosch, Helmond" } }, // i18n-ignore
  { id: "Overijssel",    isoCode: "NL-OV", slug: "overijssel",    color: "#fdba74", ar: "أوفرايسل",    en: "Overijssel",    nl: "Overijssel",    cities: { ar: "إنسخيده، زفوله، ديفينتر، ألميلو، هينغيلو",          en: "Enschede, Zwolle, Deventer, Almelo, Hengelo",                 nl: "Enschede, Zwolle, Deventer, Almelo, Hengelo" } }, // i18n-ignore
  { id: "Flevoland",     isoCode: "NL-FL", slug: "flevoland",     color: "#c4b5fd", ar: "فليفولاند",   en: "Flevoland",     nl: "Flevoland",     cities: { ar: "ألميره، ليليستاد، إيميلورد، درونتن",                en: "Almere, Lelystad, Emmeloord, Dronten",                        nl: "Almere, Lelystad, Emmeloord, Dronten" } }, // i18n-ignore
  { id: "Groningen",     isoCode: "NL-GR", slug: "groningen",     color: "#bce784", ar: "خرونينغن",    en: "Groningen",     nl: "Groningen",     cities: { ar: "خرونينغن، دلفزايل، فيندام، ستادسكانال",             en: "Groningen, Delfzijl, Veendam, Stadskanaal",                   nl: "Groningen, Delfzijl, Veendam, Stadskanaal" } }, // i18n-ignore
  { id: "Friesland",     isoCode: "NL-FR", slug: "friesland",     color: "#93c5fd", ar: "فريزلاند",    en: "Friesland",     nl: "Friesland",     cities: { ar: "ليوفاردن، سنيك، هيرينفين، دراختن",                 en: "Leeuwarden, Sneek, Heerenveen, Drachten",                     nl: "Leeuwarden, Sneek, Heerenveen, Drachten" } }, // i18n-ignore
  { id: "Drenthe",       isoCode: "NL-DR", slug: "drenthe",       color: "#d8b4fe", ar: "درينته",      en: "Drenthe",       nl: "Drenthe",       cities: { ar: "أسن، إيمين، هوخيفين، ميبل",                         en: "Assen, Emmen, Hoogeveen, Meppel",                             nl: "Assen, Emmen, Hoogeveen, Meppel" } }, // i18n-ignore
  { id: "Zeeland",       isoCode: "NL-ZE", slug: "zeeland",       color: "#6ee7b7", ar: "زيلاند",      en: "Zeeland",       nl: "Zeeland",       cities: { ar: "ميديلبورخ، فليسينغن، خوس، تيرنوزن",                 en: "Middelburg, Vlissingen, Goes, Terneuzen",                     nl: "Middelburg, Vlissingen, Goes, Terneuzen" } }, // i18n-ignore
  { id: "Limburg",       isoCode: "NL-LI", slug: "limburg",       color: "#e879f9", ar: "ليمبورخ",     en: "Limburg",       nl: "Limburg",       cities: { ar: "ماستريخت، فينلو، رورموند، هيرلن، سيتارد",           en: "Maastricht, Venlo, Roermond, Heerlen, Sittard",               nl: "Maastricht, Venlo, Roermond, Heerlen, Sittard" } }, // i18n-ignore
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

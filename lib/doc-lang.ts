/**
 * Idioma del contrato elegido por las partes. El valor se guarda en
 * `values.idioma_contrato`; los contratos anteriores, sin ese campo, siguen
 * renderizándose exactamente igual en castellano para conservar su huella.
 */
export type DocLang = "es" | "ca" | "en";

export const DOC_LANG_FIELD = "idioma_contrato";

export const DOC_LANG_OPTIONS = ["Castellano", "Català", "English"] as const;

/** Locale used to print dates in the language of the document. */
export const DOC_LOCALE: Record<DocLang, string> = {
  es: "es-ES",
  ca: "ca-ES",
  en: "en-GB",
};

export function docLang(values: Record<string, string> | null | undefined): DocLang {
  const raw = (values?.[DOC_LANG_FIELD] ?? "").trim().toLowerCase();
  if (!raw) return "es";
  if (raw === "ca" || raw.startsWith("cat") || raw.includes("catal")) return "ca";
  if (raw === "en" || raw.startsWith("eng") || raw.includes("angl")) return "en";
  return "es";
}

/** Título del modelo en el idioma del documento. */
export const DOC_TITLE: Record<DocLang, Record<string, string>> = {
  es: {
    arrendamiento_vivienda: "Arrendamiento de vivienda habitual",
    arrendamiento_temporal: "Arrendamiento de uso temporal o diferente a vivienda",
    arrendamiento_habitacion: "Arrendamiento de habitación",
    arras: "Contrato de arras",
    encargo_venta: "Encargo de venta (agencia inmobiliaria)",
  },
  ca: {
    arrendamiento_vivienda: "Arrendament d'habitatge habitual",
    arrendamiento_temporal: "Arrendament d'ús temporal o diferent de l'habitatge",
    arrendamiento_habitacion: "Arrendament d'habitació",
    arras: "Contracte d'arres",
    encargo_venta: "Encàrrec de venda (agència immobiliària)",
  },
  en: {
    arrendamiento_vivienda: "Residential lease of the habitual dwelling",
    arrendamiento_temporal: "Temporary or non-residential lease",
    arrendamiento_habitacion: "Room rental agreement",
    arras: "Earnest money agreement",
    encargo_venta: "Sale agency mandate",
  },
};

export function docTitle(typeId: string, lang: DocLang): string {
  return DOC_TITLE[lang][typeId] ?? DOC_TITLE[lang].arrendamiento_vivienda;
}

/** Nombre de la comunidad autónoma en el idioma del documento. */
export function comunidadLabel(id: string | undefined, fallback: string, lang: DocLang): string {
  if (lang === "es") return fallback;
  const names: Record<DocLang, Record<string, string>> = {
    es: {},
    ca: {
      andalucia: "Andalusia",
      aragon: "Aragó",
      asturias: "Astúries",
      illes_balears: "Illes Balears",
      canarias: "Canàries",
      cantabria: "Cantàbria",
      castilla_y_leon: "Castella i Lleó",
      castilla_la_mancha: "Castella-la Manxa",
      cataluna: "Catalunya",
      comunitat_valenciana: "Comunitat Valenciana",
      extremadura: "Extremadura",
      galicia: "Galícia",
      madrid: "Comunitat de Madrid",
      murcia: "Múrcia",
      navarra: "Navarra",
      pais_vasco: "País Basc",
      la_rioja: "La Rioja",
      ceuta: "Ceuta",
      melilla: "Melilla",
    },
    en: {
      andalucia: "Andalusia",
      aragon: "Aragon",
      asturias: "Asturias",
      illes_balears: "Balearic Islands",
      canarias: "Canary Islands",
      cantabria: "Cantabria",
      castilla_y_leon: "Castile and León",
      castilla_la_mancha: "Castile-La Mancha",
      cataluna: "Catalonia",
      comunitat_valenciana: "Valencian Community",
      extremadura: "Extremadura",
      galicia: "Galicia",
      madrid: "Community of Madrid",
      murcia: "Murcia",
      navarra: "Navarre",
      pais_vasco: "Basque Country",
      la_rioja: "La Rioja",
      ceuta: "Ceuta",
      melilla: "Melilla",
    },
  };
  return names[lang][id ?? ""] ?? fallback;
}

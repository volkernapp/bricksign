import type { DocLang } from "./doc-lang";

/**
 * Opciones cerradas del formulario en un único mapa. Solo se traducen los
 * campos de opción conocidos; los textos libres de las partes nunca pasan por
 * aquí y se conservan byte a byte.
 */
const CHOICES: Record<string, { ca: string; en: string }> = {
  "1 mes": { ca: "1 mes", en: "1 month" },
  "15 días": { ca: "15 dies", en: "15 days" },
  "15 días naturales": { ca: "15 dies naturals", en: "15 calendar days" },
  "2 meses": { ca: "2 mesos", en: "2 months" },
  "3 o más": { ca: "3 o més", en: "3 or more" },
  "30 días": { ca: "30 dies", en: "30 days" },
  "30 días naturales": { ca: "30 dies naturals", en: "30 calendar days" },
  "45 días naturales": { ca: "45 dies naturals", en: "45 calendar days" },
  "60 días": { ca: "60 dies", en: "60 days" },
  "a cargo de la agencia": { ca: "a càrrec de l'agència", en: "borne by the agency" },
  "a cargo del arrendador": { ca: "a càrrec de l'arrendador", en: "borne by the landlord" },
  "a cargo del arrendador (incluidos en la renta)": { ca: "a càrrec de l'arrendador (inclosos a la renda)", en: "borne by the landlord (included in the rent)" },
  "a cargo del arrendador incluidas en la renta": { ca: "a càrrec de l'arrendador, incloses a la renda", en: "borne by the landlord and included in the rent" },
  "a cargo del arrendatario": { ca: "a càrrec de l'arrendatari", en: "borne by the tenant" },
  "a cargo del arrendatario con contadores individuales": { ca: "a càrrec de l'arrendatari amb comptadors individuals", en: "borne by the tenant with individual meters" },
  "a cargo del arrendatario con reparto según certificación": { ca: "a càrrec de l'arrendatari amb repartiment segons certificació", en: "borne by the tenant, apportioned according to certification" },
  "a cargo del arrendatario por pacto expreso": { ca: "a càrrec de l'arrendatari per pacte exprés", en: "borne by the tenant by express agreement" },
  "a cargo del propietario con presupuesto previo": { ca: "a càrrec del propietari amb pressupost previ", en: "borne by the owner with a prior estimate" },
  "ambas partes al 50 %": { ca: "ambdues parts al 50 %", en: "both parties in equal shares" },
  "amueblada sin ropa de cama": { ca: "moblada sense roba de llit", en: "furnished without bed linen" },
  "autorizado para publicar datos del inmueble y fotos sin datos personales": { ca: "autoritzat per publicar dades de l'immoble i fotos sense dades personals", en: "authorised to publish property data and photographs without personal data" },
  "autorizado para publicar datos del inmueble, no personales": { ca: "autoritzat per publicar dades de l'immoble, no personals", en: "authorised to publish property data, not personal data" },
  "baño de uso privado": { ca: "bany d'ús privat", en: "private bathroom" },
  "casa": { ca: "casa", en: "house" },
  "chalet": { ca: "xalet", en: "detached house" },
  "cheque nominativo": { ca: "xec nominatiu", en: "named cheque" },
  "con cita previa": { ca: "amb cita prèvia", en: "by prior appointment" },
  "con cita previa y aviso de 24 horas": { ca: "amb cita prèvia i avís de 24 hores", en: "by prior appointment with 24 hours' notice" },
  "con cita previa y llaves en poder de la agencia": { ca: "amb cita prèvia i claus en poder de l'agència", en: "by prior appointment with keys held by the agency" },
  "con cita previa y presencia del propietario": { ca: "amb cita prèvia i presència del propietari", en: "by prior appointment with the owner present" },
  "confirmatorias": { ca: "confirmatòries", en: "confirmatory" },
  "desplazamiento temporal por trabajo": { ca: "desplaçament temporal per feina", en: "temporary relocation for work" },
  "devolución doblada de las arras (art. 1454 cc)": { ca: "devolució doblada de les arres (art. 1454 CC)", en: "repayment of double the earnest money (art. 1454 CC)" },
  "dúplex": { ca: "dúplex", en: "duplex" },
  "efectivo (límite 1.000 €)": { ca: "efectiu (límit 1.000 €)", en: "cash (limit €1,000)" },
  "el comprador": { ca: "el comprador", en: "the purchaser" },
  "el vendedor": { ca: "el venedor", en: "the seller" },
  "el vendedor, con devolución si no hay venta": { ca: "el venedor, amb devolució si no hi ha venda", en: "the seller, refundable if no sale takes place" },
  "en tramitación": { ca: "en tramitació", en: "in progress" },
  "estancia temporal por trabajo o estudios": { ca: "estada temporal per feina o estudis", en: "temporary stay for work or study" },
  "estudio": { ca: "estudi", en: "studio" },
  "estudios o prácticas": { ca: "estudis o pràctiques", en: "studies or internships" },
  "exclusiva": { ca: "exclusiva", en: "exclusive" },
  "exclusiva con penalización por desistimiento": { ca: "exclusiva amb penalització per desistiment", en: "exclusive with a withdrawal penalty" },
  "finaliza sin prórroga": { ca: "finalitza sense pròrroga", en: "ends without renewal" },
  "hasta un 10 %": { ca: "fins a un 10 %", en: "up to 10%" },
  "hasta un 3 %": { ca: "fins a un 3 %", en: "up to 3%" },
  "hasta un 5 %": { ca: "fins a un 5 %", en: "up to 5%" },
  "incluida": { ca: "inclosa", en: "included" },
  "incluida en zonas comunes": { ca: "inclosa a les zones comunes", en: "included in the common areas" },
  "incluidos en la renta": { ca: "inclosos a la renda", en: "included in the rent" },
  "incluidos hasta un límite mensual de consumo": { ca: "inclosos fins a un límit mensual de consum", en: "included up to a monthly consumption limit" },
  "indemnización de daños y perjuicios": { ca: "indemnització de danys i perjudicis", en: "compensation for damages" },
  "ipc general": { ca: "IPC general", en: "general CPI" },
  "local con vivienda": { ca: "local amb habitatge", en: "commercial unit with dwelling" },
  "loft": { ca: "loft", en: "loft" },
  "luz, agua, gas y wifi incluidos en la renta": { ca: "llum, aigua, gas i wifi inclosos a la renda", en: "electricity, water, gas and wifi included in the rent" },
  "mensual": { ca: "mensual", en: "monthly" },
  "ninguno: se repercuten por consumo": { ca: "cap; es repercuteixen pel consum", en: "none: charged according to consumption" },
  "no amueblado": { ca: "sense moblar", en: "unfurnished" },
  "no exclusiva (varios agentes)": { ca: "no exclusiva (diversos agents)", en: "non-exclusive (several agents)" },
  "no exigida": { ca: "no exigida", en: "not required" },
  "no incluida": { ca: "no inclosa", en: "not included" },
  "no permitidas": { ca: "no permeses", en: "not permitted" },
  "no permitidas sin consentimiento escrito": { ca: "no permeses sense consentiment escrit", en: "not permitted without written consent" },
  "no procede": { ca: "no procedeix", en: "not applicable" },
  "no prorrogable": { ca: "no prorrogable", en: "not renewable" },
  "no se pacta": { ca: "no es pacta", en: "not agreed" },
  "no se permiten visitas": { ca: "no es permeten visites", en: "no viewings permitted" },
  "obra o reforma en la vivienda del arrendatario": { ca: "obra o reforma a l'habitatge de l'arrendatari", en: "works or renovation at the tenant's dwelling" },
  "penales": { ca: "penals", en: "penal" },
  "penitenciales": { ca: "penitencials", en: "penitential" },
  "permitidas": { ca: "permeses", en: "permitted" },
  "permitidas con autorización": { ca: "permeses amb autorització", en: "permitted with authorisation" },
  "permitidas con autorización escrita del arrendador": { ca: "permeses amb autorització escrita de l'arrendador", en: "permitted with the landlord's written authorisation" },
  "permitidas menores sin modificar estructura": { ca: "permeses obres menors sense modificar l'estructura", en: "minor works permitted without altering the structure" },
  "permitidas según anexo": { ca: "permeses segons annex", en: "permitted as set out in the annex" },
  "permitido solo con autorización escrita del arrendador": { ca: "permès només amb autorització escrita de l'arrendador", en: "permitted only with the landlord's written authorisation" },
  "permitidos con consentimiento escrito del arrendador": { ca: "permesos amb consentiment escrit de l'arrendador", en: "permitted with the landlord's written consent" },
  "piso": { ca: "pis", en: "flat" },
  "por acuerdo expreso de las partes": { ca: "per acord exprés de les parts", en: "by express agreement of the parties" },
  "prohibido": { ca: "prohibit", en: "prohibited" },
  "prohibidos (art. 8 lau)": { ca: "prohibits (art. 8 LAU)", en: "prohibited (art. 8 LAU)" },
  "prorrogable por acuerdo expreso y por meses completos": { ca: "prorrogable per acord exprés i per mesos complets", en: "renewable by express agreement and in complete months" },
  "prórroga automática por periodos anuales": { ca: "pròrroga automàtica per períodes anuals", en: "automatic renewal in annual periods" },
  "prórroga automática por periodos iguales": { ca: "pròrroga automàtica per períodes iguals", en: "automatic renewal for equal periods" },
  "prórroga automática por periodos mensuales hasta doce meses": { ca: "pròrroga automàtica per períodes mensuals fins a dotze mesos", en: "automatic renewal in monthly periods up to twelve months" },
  "pérdida total de las arras": { ca: "pèrdua total de les arres", en: "total loss of the earnest money" },
  "quincenal": { ca: "quinzenal", en: "fortnightly" },
  "requiere acuerdo escrito": { ca: "requereix acord escrit", en: "requires written agreement" },
  "residencia habitual en vivienda compartida": { ca: "residència habitual en habitatge compartit", en: "habitual residence in shared housing" },
  "se pacta, hasta el 100 % del precio": { ca: "es pacta, fins al 100 % del preu", en: "agreed, up to 100% of the price" },
  "se pacta, hasta el 70 % del precio": { ca: "es pacta, fins al 70 % del preu", en: "agreed, up to 70% of the price" },
  "se pacta, hasta el 80 % del precio": { ca: "es pacta, fins al 80 % del preu", en: "agreed, up to 80% of the price" },
  "segunda residencia con estancia intermitente": { ca: "segona residència amb estada intermitent", en: "second home with intermittent stays" },
  "según consumo certificado": { ca: "segons consum certificat", en: "according to certified consumption" },
  "semanal": { ca: "setmanal", en: "weekly" },
  "semiamueblado": { ca: "semimoblat", en: "semi-furnished" },
  "sin actualización": { ca: "sense actualització", en: "no review" },
  "sin amueblar": { ca: "sense moblar", en: "unfurnished" },
  "sin margen": { ca: "sense marge", en: "no margin" },
  "sin prórroga: finaliza en la fecha pactada": { ca: "sense pròrroga: finalitza a la data pactada", en: "no renewal: ends on the agreed date" },
  "solo agua y wifi incluidos": { ca: "només aigua i wifi inclosos", en: "only water and wifi included" },
  "solo en presencia del arrendatario": { ca: "només en presència de l'arrendatari", en: "only in the tenant's presence" },
  "temporada vacacional de invierno": { ca: "temporada vacacional d'hivern", en: "winter holiday season" },
  "temporada vacacional de verano": { ca: "temporada vacacional d'estiu", en: "summer holiday season" },
  "total del periodo": { ca: "total del període", en: "total for the period" },
  "totalmente amueblada y equipada": { ca: "totalment moblada i equipada", en: "fully furnished and equipped" },
  "totalmente amueblado": { ca: "totalment moblat", en: "fully furnished" },
  "transferencia bancaria a cuenta del vendedor": { ca: "transferència bancària al compte del venedor", en: "bank transfer to the seller's account" },
  "uso distinto a vivienda": { ca: "ús diferent de l'habitatge", en: "use other than housing" },
  "visitas virtuales y presenciales": { ca: "visites virtuals i presencials", en: "virtual and in-person viewings" },
  "vivienda habitual con despacho profesional": { ca: "habitatge habitual amb despatx professional", en: "habitual residence with a professional office" },
  "vivienda habitual de unidad familiar": { ca: "habitatge habitual d'unitat familiar", en: "habitual residence of the family unit" },
  "vivienda habitual del arrendatario": { ca: "habitatge habitual de l'arrendatari", en: "the tenant's habitual residence" },
  "vivienda habitual y permanente": { ca: "habitatge habitual i permanent", en: "habitual and permanent residence" },
  "ático": { ca: "àtic", en: "penthouse" },
  "índice de referencia (ira) publicado por el ine": { ca: "índex de referència (IRA) publicat per l'INE", en: "reference index (IRA) published by the Spanish statistics office (INE)" },
};

/** Unidades y nombres institucionales que aparecen en textos del sistema. */
const PHRASES: Record<Exclude<DocLang, "es">, Record<string, string>> = {
  ca: {
    meses: "mesos",
    mes: "mes",
    "días": "dies",
    "día": "dia",
    naturales: "naturals",
    Decreto: "Decret",
    "catalán": "català",
    "aranés": "aranès",
    castellano: "castellà",
    "Cédula de habitabilidad": "Cèdula d'habitabilitat",
    "código y vigencia se hacen constar en el contrato":
      "codi i vigència es fan constar al contracte",
    "de clase A, B o provisional": "de classe A, B o provisional",
  },
  en: {
    meses: "months",
    mes: "month",
    "días": "days",
    "día": "day",
    naturales: "calendar",
    Decreto: "Decree",
    "catalán": "Catalan",
    "aranés": "Aranese",
    castellano: "Spanish",
    "Cédula de habitabilidad": "Habitation certificate",
    "código y vigencia se hacen constar en el contrato":
      "code and validity are stated in the agreement",
    "de clase A, B o provisional": "class A, B or provisional",
  },
};

/** Campos de opción cuyo valor se imprime en el documento. */
export const CHOICE_KEYS = [
  "actualizacion",
  "banos_compartidos",
  "causa_temporal",
  "destino",
  "exclusiva",
  "fianza_meses",
  "forma_pago",
  "gastos_comunidad",
  "gastos_marketing",
  "habitacion_amueblada",
  "ibi",
  "inmueble_amueblado",
  "inmueble_certificado",
  "inmueble_tipo",
  "limpieza",
  "mascotas",
  "obras",
  "pagador_comision",
  "plazo_financiacion",
  "preaviso",
  "precio_negociable",
  "proteccion_datos",
  "prorroga",
  "prorroga_temporal",
  "renta_periodo",
  "renovacion",
  "servicios_incluidos",
  "subarriendo",
  "suministros",
  "visitas",
] as const;

function capitalize(original: string, translated: string): string {
  return /^[A-ZÀ-Ý]/.test(original.trim())
    ? translated.charAt(0).toUpperCase() + translated.slice(1)
    : translated;
}

/** Traduce una opción cerrada; undefined si el valor no es una opción conocida. */
export function localizeChoice(
  lang: DocLang,
  value: string | undefined | null,
): string | undefined {
  if (!value || lang === "es") return undefined;
  const entry = CHOICES[value.trim().toLowerCase()];
  return entry ? capitalize(value, entry[lang]) : undefined;
}

/** Traduce unidades y nombres institucionales de textos controlados por el sistema. */
export function localizePhrase(
  lang: DocLang,
  value: string | undefined | null,
): string | undefined | null {
  if (!value || lang === "es") return value;
  let out = value;
  for (const [from, to] of Object.entries(PHRASES[lang])) {
    out = out.replace(new RegExp(`\\b${from}\\b`, "g"), to);
  }
  return out;
}

/** Copia los valores traduciendo solo las opciones cerradas impresas. */
export function withLocalizedChoices(
  lang: DocLang,
  values: Record<string, string>,
): Record<string, string> {
  if (lang === "es") return values;
  const out = { ...values };
  for (const key of CHOICE_KEYS) {
    const translated = localizeChoice(lang, values[key]);
    if (translated) out[key] = translated;
  }
  return out;
}

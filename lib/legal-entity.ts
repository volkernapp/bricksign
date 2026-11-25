/**
 * Datos del titular del servicio que exige el art. 10 de la LSSI (Ley 34/2002)
 * y que también identifican al responsable del tratamiento en la política de
 * privacidad.
 *
 * Rellena cada campo antes de abrir el sitio al público. Mientras estén vacíos,
 * las páginas legales muestran «Pendiente de completar» y un aviso.
 */
export const LEGAL_ENTITY = {
  /** Denominación social exacta, o nombre y apellidos si es autónomo. */
  legalName: "Dimension eXpert LLC",
  /** Nombre comercial con el que se presta el servicio. */
  tradeName: "BrickSign",
  /** NIF o CIF con la letra de control. */
  nif: "35-2823149",
  /** Domicilio fiscal completo: calle, número, CP, municipio, provincia, país. */
  address: "Anillo Fray Junípero Serra 9200, Piso 7, El Marqués, Querétaro 76146, México",
  /** Teléfono de atención al público. */
  phone: "+1 214 444 3548",
  /** Correo de contacto general. */
  email: "info@bricksign.es",
  /** Correo para ejercer derechos de protección de datos. */
  privacyEmail: "privacidad@bricksign.es",
  /** Datos de inscripción registral (solo sociedades). */
  registry: "Inscrita en el Estado de Delaware con el número 20233525664",
  /** Actividad o epígrafe IAE/CNAE. */
  activity: "Desarrollo y comercialización de software (SaaS) para la elaboración y firma de contratos inmobiliarios",
};

/**
 * Versión vigente de los términos de uso. Se guarda con cada aceptación para
 * poder demostrar bajo qué texto contrató cada espacio de trabajo; cámbiala
 * cuando modifiques el contenido de /legal/terminos. El sufijo distingue dos
 * revisiones del mismo día.
 */
export const TERMS_VERSION = "2026-11-25-3";

/** Valor visible de un campo del titular: el dato real o el marcador si aún falta. */
export function legalValue(field: keyof typeof LEGAL_ENTITY): string {
  return LEGAL_ENTITY[field].trim() || "Pendiente de completar";
}

const REQUIRED_LABELS: Array<[keyof typeof LEGAL_ENTITY, string]> = [
  ["legalName", "denominación social (o nombre y apellidos si es autónomo)"],
  ["nif", "NIF/CIF"],
  ["address", "domicilio fiscal completo"],
  ["phone", "teléfono de contacto"],
  ["activity", "actividad o epígrafe IAE/CNAE"],
];

// `registry` no es obligatorio para autónomos: si no hay inscripción, puede
// quedarse vacío o indicarse «No aplica».

/** Campos obligatorios que aún están vacíos, con su etiqueta legible. */
export function missingLegalFields(): string[] {
  return REQUIRED_LABELS.filter(([key]) => !LEGAL_ENTITY[key].trim()).map(([, label]) => label);
}

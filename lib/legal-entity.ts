/**
 * Datos del titular del servicio que exige el art. 10 de la LSSI (Ley 34/2002)
 * y que también identifican al responsable del tratamiento en la política de
 * privacidad.
 *
 * Rellena cada campo antes de abrir el sitio al público. Mientras estén vacíos,
 * las páginas legales muestran «Pendiente de completar» y un aviso.
 */
export interface LegalEntity {
  /** Denominación social exacta, o nombre y apellidos si es autónomo. */
  legalName: string;
  /** Nombre comercial con el que se presta el servicio. */
  tradeName: string;
  /** NIF o CIF con la letra de control. */
  nif: string;
  /** Domicilio fiscal completo: calle, número, CP, municipio, provincia, país. */
  address: string;
  /** Teléfono de atención al público. */
  phone: string;
  /** Correo de contacto general. */
  email: string;
  /** Correo para ejercer derechos de protección de datos. */
  privacyEmail: string;
  /** Datos de inscripción registral (solo sociedades). */
  registry: string;
  /** Actividad o epígrafe IAE/CNAE. */
  activity: string;
}

export const LEGAL_ENTITY: LegalEntity = {
  legalName: "",
  tradeName: "BrickSign",
  nif: "",
  address: "",
  phone: "",
  email: "hola@bricksign.es",
  privacyEmail: "privacidad@bricksign.es",
  registry: "",
  activity: "",
};

export const PENDING_LEGAL_VALUE = "Pendiente de completar";

/** Valor visible: el dato real o un marcador mientras no se rellene. */
export function legalValue(value: string): string {
  return value.trim() || PENDING_LEGAL_VALUE;
}

const REQUIRED_LABELS: Array<[keyof LegalEntity, string]> = [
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

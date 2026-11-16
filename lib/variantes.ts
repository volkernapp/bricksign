/**
 * Catálogo de variantes autonómicas para los contratos.
 *
 * Derivado de `variantes-autonomicas/*-v2.md` (19 territorios). Recoge solo lo
 * que afecta a la redacción y a la firma del contrato: fianza, depósito
 * administrativo, cédula de habitabilidad, preaviso, actualización de renta,
 * idioma y zonas de mercado tensionado. Los tipos fiscales y las VUT quedan en
 * los ficheros markdown porque cambian con más frecuencia y no alteran el texto
 * del contrato de arrendamiento.
 *
 * La fianza y los preavisos vienen de la LAU estatal y son iguales en todo el
 * territorio; lo autonómico es el depósito administrativo, la cédula, el idioma
 * y las zonas tensionadas. Revisión jurídica pendiente antes de usar los textos
 * en un contrato firmado.
 */

export type ComunidadId =
  | "andalucia"
  | "aragon"
  | "asturias"
  | "illes_balears"
  | "canarias"
  | "cantabria"
  | "castilla_la_mancha"
  | "castilla_y_leon"
  | "cataluna"
  | "comunitat_valenciana"
  | "extremadura"
  | "galicia"
  | "madrid"
  | "murcia"
  | "navarra"
  | "pais_vasco"
  | "la_rioja"
  | "ceuta"
  | "melilla";

export interface Fianza {
  /** Mensualidades de renta en vivienda habitual (art. 36 LAU). */
  mesesVivienda: number;
  /** Mensualidades en uso distinto del de vivienda. */
  mesesUsoDistinto: number;
}

export interface Deposito {
  /** Depósito de la fianza ante la administración autonómica. */
  obligatorio: boolean;
  organismo: string | null;
  /** Plazo de ingreso, tal y como lo fija la norma autonómica. */
  plazo: string | null;
  nota: string | null;
}

export interface Cedula {
  /** Si el territorio exige cédula de habitabilidad propia. */
  exigible: boolean;
  /** Documento que acredita la habitabilidad en ese territorio. */
  documento: string;
  norma: string | null;
}

export interface Preaviso {
  /** Meses de antelación del arrendador para no renovar (art. 10 LAU). */
  arrendadorMeses: number;
  /** Meses de antelación del arrendatario para no renovar (art. 10 LAU). */
  arrendatarioMeses: number;
  /** Días para desistir tras los seis primeros meses (art. 11 LAU). */
  desistimientoDias: number;
  nota: string | null;
}

export interface Actualizacion {
  /** Índice aplicable a los contratos posteriores a la Ley 12/2023. */
  indice: string;
  nota: string;
}

export interface Idioma {
  cooficiales: string[];
  /** Derecho a recibir el contrato y la información en la lengua elegida. */
  nota: string | null;
}

export interface ZonasTensionadas {
  declaradas: boolean;
  detalle: string;
}

export interface VarianteAutonomica {
  id: ComunidadId;
  nombre: string;
  fianza: Fianza;
  deposito: Deposito;
  cedula: Cedula;
  preaviso: Preaviso;
  actualizacion: Actualizacion;
  idioma: Idioma;
  zonasTensionadas: ZonasTensionadas;
  /** Fichero del que se deriva este registro. */
  fuente: string;
}

const FIANZA_LAU: Fianza = { mesesVivienda: 1, mesesUsoDistinto: 2 };

const PREAVISO_LAU: Preaviso = {
  arrendadorMeses: 4,
  arrendatarioMeses: 2,
  desistimientoDias: 30,
  nota: null,
};

const ACTUALIZACION_IRAV: Actualizacion = {
  indice: "IRAV",
  nota: "En contratos desde el 26/05/2023 la actualización anual no puede superar el Índice de Referencia de Arrendamientos de Vivienda (Ley 12/2023).",
};

const SIN_DEPOSITO = (nota: string): Deposito => ({
  obligatorio: false,
  organismo: null,
  plazo: null,
  nota,
});

const DEPOSITO = (organismo: string, plazo: string, nota: string | null = null): Deposito => ({
  obligatorio: true,
  organismo,
  plazo,
  nota,
});

const SIN_CEDULA = (documento: string, norma: string | null): Cedula => ({
  exigible: false,
  documento,
  norma,
});

const SOLO_CASTELLANO: Idioma = {
  cooficiales: [],
  nota: "El castellano es la única lengua oficial; un contrato en idioma extranjero necesita traducción jurada para su eficacia registral.",
};

export const VARIANTES: Record<ComunidadId, VarianteAutonomica> = {
  andalucia: {
    id: "andalucia",
    nombre: "Andalucía",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO(
      "Agencia de Vivienda y Rehabilitación de Andalucía (AVRA)",
      "1 mes",
      "Art. 82 de la Ley 8/1997.",
    ),
    cedula: SIN_CEDULA(
      "Licencia de Primera Ocupación o declaración responsable de ocupación municipal",
      "Art. 138 de la Ley 7/2021 (LISTA)",
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "La Junta no ha declarado zonas tensionadas." },
    fuente: "variantes-autonomicas/01_andalucia_inmobiliario_juridico-v2.md",
  },
  aragon: {
    id: "aragon",
    nombre: "Aragón",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Subdirección Provincial de Vivienda del Gobierno de Aragón", "2 meses", "Ley 10/1992 y Decreto 191/2017."),
    cedula: SIN_CEDULA("Licencia municipal de primera ocupación o declaración responsable", null),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración en Zaragoza, Huesca ni Teruel." },
    fuente: "variantes-autonomicas/02_aragon_inmobiliario_juridico-v2.md",
  },
  asturias: {
    id: "asturias",
    nombre: "Principado de Asturias",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Dirección General de Vivienda del Principado de Asturias", "1 mes", "Decreto 18/2017."),
    cedula: SIN_CEDULA("Licencia municipal de primera ocupación", null),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: {
      declaradas: false,
      detalle: "Estudios previos en Gijón, Oviedo y Avilés; sin declaración vigente.",
    },
    fuente: "variantes-autonomicas/03_asturias_inmobiliario_juridico-v2.md",
  },
  illes_balears: {
    id: "illes_balears",
    nombre: "Illes Balears",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Institut Balear de l'Habitatge (IBAVI)", "30 días (1 mes)", "Art. 45 de la Ley 5/2018 y Decreto 22/2019."),
    cedula: {
      exigible: true,
      documento: "Cédula de habitabilidad del Consell insular",
      norma: "Decreto 145/1997, condiciones de habitabilidad de la Ley 5/2018",
    },
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: {
      cooficiales: ["catalán"],
      nota: "El catalán es lengua propia y oficial; el contrato puede redactarse en catalán o castellano.",
    },
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración en ninguna de las islas." },
    fuente: "variantes-autonomicas/04_illes_balears_inmobiliario_juridico-v2.md",
  },
  canarias: {
    id: "canarias",
    nombre: "Canarias",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Instituto Canario de la Vivienda (ICAVI)", "1 mes", "Art. 94 de la Ley 2/2003 y Decreto 102/2017."),
    cedula: SIN_CEDULA(
      "Cédula suprimida; se acredita con la licencia o declaración responsables municipal de primera ocupación",
      "Decreto 117/2006",
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración en el archipiélago." },
    fuente: "variantes-autonomicas/05_canarias_inmobiliario_juridico-v2.md",
  },
  cantabria: {
    id: "cantabria",
    nombre: "Cantabria",
    fianza: FIANZA_LAU,
    deposito: SIN_DEPOSITO("No hay depósito administrativo obligatorio; la fianza queda en poder del arrendador."),
    cedula: SIN_CEDULA("Cédula suprimida; licencia municipal de primera ocupación", "Ley de Cantabria 2/2001"),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/06_cantabria_inmobiliario_juridico-v2.md",
  },
  castilla_la_mancha: {
    id: "castilla_la_mancha",
    nombre: "Castilla-La Mancha",
    fianza: FIANZA_LAU,
    deposito: SIN_DEPOSITO("No hay depósito administrativo obligatorio."),
    cedula: SIN_CEDULA("No existe cédula; licencia municipal de ocupación", null),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/07_castilla_la_mancha_inmobiliario_juridico-v2.md",
  },
  castilla_y_leon: {
    id: "castilla_y_leon",
    nombre: "Castilla y León",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO(
      "Cámara de la Propiedad Urbana de la provincia (o Servicio Territorial de Fomento)",
      "1 mes",
    ),
    cedula: SIN_CEDULA("Cédula suprimida; licencia municipal de primera ocupación", null),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/08_castilla_y_leon_inmobiliario_juridico-v2.md",
  },
  cataluna: {
    id: "cataluna",
    nombre: "Cataluña",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO(
      "Institut Català del Sòl (INCASÒL)",
      "2 meses",
      "Ley 13/1996 de fianzas; el incumplimiento lleva recargos.",
    ),
    cedula: {
      exigible: true,
      documento: "Cédula de habitabilidad (código y vigencia se hacen constar en el contrato)",
      norma: "Decreto 141/2012",
    },
    preaviso: {
      arrendadorMeses: 4,
      arrendatarioMeses: 2,
      desistimientoDias: 30,
      nota: "Prórroga extraordinaria de hasta 3 años a solicitud del arrendatario, con preaviso de 1 mes.",
    },
    actualizacion: ACTUALIZACION_IRAV,
    idioma: {
      cooficiales: ["catalán", "aranés"],
      nota: "Catalán y castellano son oficiales (aranés en la Val d'Aran); el arrendatario tiene derecho a recibir contrato e información precontractual en la lengua oficial que elija (Ley 1/1998).",
    },
    zonasTensionadas: {
      declaradas: true,
      detalle: "Más de 270 municipios, incluida el área metropolitana de Barcelona, Girona, Tarragona y Lleida.",
    },
    fuente: "variantes-autonomicas/09_cataluna_inmobiliario_juridico-v2.md",
  },
  comunitat_valenciana: {
    id: "comunitat_valenciana",
    nombre: "Comunitat Valenciana",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO(
      "Conselleria de Hacienda/Vivienda (Agencia Tributaria Valenciana)",
      "15 días hábiles (o 1 mes según modalidad)",
      "Decreto 333/1995; tramitación telemática.",
    ),
    cedula: SIN_CEDULA(
      "Cédula sustituida por la certificación municipal de habitabilidad y la licencia de ocupación",
      "Ley 3/2004 (LOFCE) y Decreto Legislativo 1/2021 (LOTUP)",
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: {
      cooficiales: ["valenciano"],
      nota: "Valenciano y castellano son oficiales (Ley 4/1983); el consumidor puede exigir el contrato en valenciano.",
    },
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/10_comunitat_valenciana_inmobiliario_juridico-v2.md",
  },
  extremadura: {
    id: "extremadura",
    nombre: "Extremadura",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Junta de Extremadura (Caja General de Depósitos)", "1 mes"),
    cedula: SIN_CEDULA(
      "Cédula suprimida; licencia o comunicación previa de primera ocupación",
      null,
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/11_extremadura_inmobiliario_juridico-v2.md",
  },
  galicia: {
    id: "galicia",
    nombre: "Galicia",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Instituto Galego da Vivenda e Solo (IGVS)", "1 mes", "Decreto 42/2011."),
    cedula: SIN_CEDULA(
      "Cédula sustituida por la licencia o comunicación previa de primera ocupación",
      "Ley 2/2016 del suelo de Galicia",
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: {
      cooficiales: ["gallego"],
      nota: "Gallego y castellano son oficiales; el contrato puede redactarse en gallego.",
    },
    zonasTensionadas: { declaradas: true, detalle: "A Coruña declarada zona tensionada en 2025." },
    fuente: "variantes-autonomicas/12_galicia_inmobiliario_juridico-v2.md",
  },
  madrid: {
    id: "madrid",
    nombre: "Comunidad de Madrid",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO(
      "Agencia de Vivienda Social de la Comunidad de Madrid",
      "30 días hábiles",
      "Decreto 181/1996.",
    ),
    cedula: SIN_CEDULA(
      "Cédula suprimida; licencia de primera ocupación o declaración responsable",
      "Decreto 111/2018",
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración; libertad de pacto de la renta inicial." },
    fuente: "variantes-autonomicas/13_madrid_inmobiliario_juridico-v2.md",
  },
  murcia: {
    id: "murcia",
    nombre: "Región de Murcia",
    fianza: FIANZA_LAU,
    deposito: SIN_DEPOSITO("No hay depósito administrativo obligatorio."),
    cedula: SIN_CEDULA(
      "Cédula sustituida por la licencia o declaración responsable de primera ocupación",
      "Ley 13/2015 de ordenación territorial",
    ),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/14_murcia_inmobiliario_juridico-v2.md",
  },
  navarra: {
    id: "navarra",
    nombre: "Comunidad Foral de Navarra",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO(
      "Departamento de Vivienda del Gobierno de Navarra (Registro de Contratos de Arrendamiento)",
      "1 mes",
    ),
    cedula: {
      exigible: true,
      documento: "Cédula de habitabilidad de clase A, B o provisional",
      norma: "Decreto Foral 142/2004",
    },
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: {
      cooficiales: ["euskera"],
      nota: "El euskera es oficial en la zona vascófona; en el resto rige el castellano.",
    },
    zonasTensionadas: {
      declaradas: true,
      detalle: "21 municipios, incluida Pamplona/Iruña y su comarca.",
    },
    fuente: "variantes-autonomicas/15_navarra_inmobiliario_juridico-v2.md",
  },
  pais_vasco: {
    id: "pais_vasco",
    nombre: "País Vasco (Euskadi)",
    fianza: FIANZA_LAU,
    deposito: DEPOSITO("Bizilagun (Departamento de Vivienda del Gobierno Vasco)", "1 mes", "Decreto 42/2016."),
    cedula: SIN_CEDULA(
      "Cédula sustituida por la licencia de primera utilización",
      "Ley 2/2006 y Decreto 80/2022",
    ),
    preaviso: {
      arrendadorMeses: 4,
      arrendatarioMeses: 2,
      desistimientoDias: 30,
      nota: "Prórrogas extraordinarias: 1 año por vulnerabilidad acreditada y hasta 3 años en zona tensionada.",
    },
    actualizacion: ACTUALIZACION_IRAV,
    idioma: {
      cooficiales: ["euskera"],
      nota: "Euskera y castellano son oficiales; el contrato puede redactarse en euskera.",
    },
    zonasTensionadas: {
      declaradas: true,
      detalle: "Bilbao, Vitoria-Gasteiz, Donostia-San Sebastián, Barakaldo, Irun, Errenteria y otros municipios.",
    },
    fuente: "variantes-autonomicas/16_pais_vasco_inmobiliario_juridico-v2.md",
  },
  la_rioja: {
    id: "la_rioja",
    nombre: "La Rioja",
    fianza: FIANZA_LAU,
    deposito: SIN_DEPOSITO("Depósito administrativo suprimido; la fianza queda en poder del arrendador."),
    cedula: {
      exigible: true,
      documento: "Cédula de habitabilidad",
      norma: "Decreto 28/2013",
    },
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/17_la_rioja_inmobiliario_juridico-v2.md",
  },
  ceuta: {
    id: "ceuta",
    nombre: "Ciudad Autónoma de Ceuta",
    fianza: FIANZA_LAU,
    deposito: SIN_DEPOSITO("Sin depósito administrativo: la ciudad no tiene potestad legislativa para imponerlo."),
    cedula: SIN_CEDULA("Licencia municipal de primera ocupación o declaración responsable equivalente", null),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/18_ceuta_inmobiliario_juridico-v2.md",
  },
  melilla: {
    id: "melilla",
    nombre: "Ciudad Autónoma de Melilla",
    fianza: FIANZA_LAU,
    deposito: SIN_DEPOSITO("Sin depósito administrativo: la ciudad no tiene potestad legislativa para imponerlo."),
    cedula: SIN_CEDULA("Licencia municipal de primera ocupación o declaración responsable equivalente", null),
    preaviso: PREAVISO_LAU,
    actualizacion: ACTUALIZACION_IRAV,
    idioma: SOLO_CASTELLANO,
    zonasTensionadas: { declaradas: false, detalle: "Sin declaración vigente." },
    fuente: "variantes-autonomicas/19_melilla_inmobiliario_juridico-v2.md",
  },
};

/** Todos los territorios, en el orden de los ficheros de origen. */
export const VARIANTES_LIST: VarianteAutonomica[] = Object.values(VARIANTES);

/** Resuelve una variante por identificador o por nombre visible. */
export function getVariante(id: string | null | undefined): VarianteAutonomica | null {
  if (!id) return null;
  const key = id
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  if (key in VARIANTES) return VARIANTES[key as ComunidadId];
  const byName = VARIANTES_LIST.find(
    (variante) =>
      variante.nombre
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") ===
      (id ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, ""),
  );
  return byName ?? null;
}

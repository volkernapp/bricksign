import { DOC_LANG_FIELD, DOC_LANG_OPTIONS } from "./doc-lang";
import type { ContractTypeId } from "./tenant-db";
import { getVariante, VARIANTES_LIST } from "./variantes";

export type FieldType =
  | "text"
  | "textarea"
  | "date"
  | "number"
  | "money"
  | "email"
  | "tel"
  | "select"
  | "checkbox"
  | "nif"
  | "iban";

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: string[];
  suffix?: string;
  showIf?: { field: string; equals: string };
  colSpan?: 1 | 2;
}

export interface SectionDef {
  id: string;
  title: string;
  description: string;
  fields: FieldDef[];
}

export interface ContractTypeDef {
  id: ContractTypeId;
  label: string;
  short: string;
  description: string;
  legalBasis: string[];
  sections: SectionDef[];
  badge: string;
}

const party = (prefix: string, role: string, required = true): FieldDef[] => [
  {
    name: `${prefix}_nombre`,
    label: `${role} · nombre y apellidos / razón social`,
    type: "text",
    required,
    colSpan: 2,
    placeholder: "Ej. María López Serrano",
  },
  { name: `${prefix}_nif`, label: `${role} · NIF / NIE / CIF`, type: "nif", required, placeholder: "12345678Z" },
  { name: `${prefix}_estado_civil`, label: "Estado civil / representación", type: "text", placeholder: "Casada, en régimen de gananciales" },
  { name: `${prefix}_domicilio`, label: `${role} · domicilio`, type: "text", required, colSpan: 2, placeholder: "Calle, número, piso, CP y localidad" },
  { name: `${prefix}_email`, label: `${role} · email`, type: "email", required, placeholder: "nombre@correo.es" },
  { name: `${prefix}_telefono`, label: `${role} · teléfono`, type: "tel", placeholder: "+34 600 000 000" },
];

const propertyFields: FieldDef[] = [
  {
    name: "inmueble_direccion",
    label: "Dirección del inmueble",
    type: "text",
    required: true,
    colSpan: 2,
    placeholder: "Calle Mayor 14, 3º B",
  },
  { name: "inmueble_cp", label: "Código postal", type: "text", required: true, placeholder: "28013" },
  { name: "inmueble_municipio", label: "Municipio", type: "text", required: true, placeholder: "Madrid" },
  { name: "inmueble_provincia", label: "Provincia", type: "text", required: true, placeholder: "Madrid" },
  { name: "inmueble_refcatastral", label: "Referencia catastral", type: "text", placeholder: "9872023VH5797S0001WX", help: "Consulta en la Sede Electrónica del Catastro." },
  {
    name: "inmueble_tipo",
    label: "Tipo de inmueble",
    type: "select",
    required: true,
    options: ["Piso", "Casa", "Ático", "Dúplex", "Estudio", "Loft", "Chalet", "Local con vivienda"],
  },
  { name: "inmueble_superficie", label: "Superficie construida", type: "number", suffix: "m²", placeholder: "85" },
  { name: "inmueble_habitaciones", label: "Habitaciones", type: "number", placeholder: "3" },
  { name: "inmueble_banos", label: "Baños", type: "number", placeholder: "2" },
  {
    name: "inmueble_amueblado",
    label: "Amueblado",
    type: "select",
    options: ["No amueblado", "Semiamueblado", "Totalmente amueblado"],
  },
  {
    name: "inmueble_anexos",
    label: "Anexos incluidos",
    type: "text",
    colSpan: 2,
    placeholder: "Plaza de garaje nº 12 y trastero nº 4",
  },
  {
    name: "inmueble_certificado",
    label: "Certificado de eficiencia energética",
    type: "select",
    options: ["A", "B", "C", "D", "E", "F", "G", "En tramitación"],
  },
  {
    name: "inmueble_registro",
    label: "Registro de la Propiedad · finca registral",
    type: "text",
    placeholder: "Registro nº 3 de Madrid, finca 45.123",
  },
  {
    name: "inmueble_propiedad_horizontal",
    label: "El inmueble forma parte de un edificio en régimen de propiedad horizontal",
    type: "select",
    options: ["Sí", "No"],
    help: "Si es «Sí», se adjuntará como anexo la referencia a la escritura de división horizontal y a los estatutos de la comunidad (Ley 49/1960, de 21 de julio, de Propiedad Horizontal).",
  },
];

const CONTRACT_TYPES_BASE: ContractTypeDef[] = [
  {
    id: "arrendamiento_vivienda",
    label: "Arrendamiento de vivienda habitual",
    short: "Vivienda habitual",
    description:
      "Contrato de arrendamiento destinado a vivienda permanente del arrendatario, con la duración mínima y la prórroga obligatoria que fija la LAU.",
    legalBasis: [
      "Ley 29/1994, de 24 de noviembre, de Arrendamientos Urbanos (arts. 6, 9, 12, 14, 17, 18, 20, 21, 36 y 37)",
      "Real Decreto-ley 7/2019, de 1 de marzo, de medidas urgentes en materia de vivienda y alquiler",
      "Ley 12/2023, de 24 de mayo, por el derecho a la vivienda",
      "Resolución de 18 de diciembre de 2024, del Instituto Nacional de Estadística, por la que se define el índice de referencia para la actualización anual de las rentas (disposición adicional 11.ª LAU)",
    ],
    badge: "LAU · vivienda permanente",
    sections: [
      {
        id: "partes",
        title: "Arrendadores y arrendatarios",
        description: "Datos completos de las partes que firman. El primer arrendador debe coincidir con el titular registral o su representante.",
        fields: [
          ...party("arrendador", "Arrendador/a"),
          { name: "arrendador_titularidad", label: "Título de titularidad", type: "select", options: ["Pleno dominio", "Nuda propiedad", "Usufructo", "Representación acreditada"], required: true },
          ...party("arrendatario", "Arrendatario/a"),
          { name: "arrendatario_num", label: "Número de arrendatarios", type: "select", options: ["1", "2"], help: "Con dos arrendatarios se generan dos bloques de firma." },
          { name: "arrendatario2_nombre", label: "Segundo arrendatario · nombre y apellidos", type: "text", showIf: { field: "arrendatario_num", equals: "2" } },
          { name: "arrendatario2_nif", label: "Segundo arrendatario · NIF / NIE", type: "nif", showIf: { field: "arrendatario_num", equals: "2" } },
        ],
      },
      {
        id: "inmueble",
        title: "La vivienda arrendada",
        description: "Identificación del inmueble y de sus anexos. Los datos catastrales y registrales evitan confusiones sobre el objeto del contrato.",
        fields: propertyFields,
      },
      {
        id: "economia",
        title: "Renta, fianza y gastos",
        description: "Renta, forma de pago, fianza legal de un mes y reparto de suministros conforme a la LAU y la Ley 12/2023.",
        fields: [
          { name: "renta_mensual", label: "Renta mensual", type: "money", required: true, placeholder: "950", suffix: "€" },
          { name: "renta_dia_pago", label: "Día de pago", type: "select", options: ["1", "5", "10", "15"], required: true },
          { name: "renta_iban", label: "IBAN para el pago de la renta", type: "iban", required: true, colSpan: 2, placeholder: "ES91 2100 0418 4502 0005 1332" },
          { name: "fianza_meses", label: "Fianza legal", type: "select", options: ["1", "2"], required: true, help: "Un mes de renta para vivienda habitual (art. 36.1 LAU)." },
          { name: "garantia_adicional", label: "Garantía adicional", type: "money", suffix: "€", help: "Máximo dos mensualidades adicionales en vivienda habitual." },
          { name: "actualizacion", label: "Actualización anual de la renta", type: "select", required: true, options: ["Índice de referencia (IRA) publicado por el INE", "IPC general", "Sin actualización", "Por acuerdo expreso de las partes"] },
          { name: "suministros", label: "Suministros (luz, agua, gas, basuras)", type: "select", required: true, options: ["A cargo del arrendatario con contadores individuales", "A cargo del arrendador incluidas en la renta", "A cargo del arrendatario con reparto según certificación"] },
          { name: "gastos_comunidad", label: "Gastos de comunidad", type: "select", required: true, options: ["A cargo del arrendador", "A cargo del arrendatario"] },
          { name: "ibi", label: "IBI y tasas municipales", type: "select", required: true, options: ["A cargo del arrendador", "A cargo del arrendatario por pacto expreso"] },
          { name: "seguro_arrendatario", label: "Obligación de seguro de contenido y responsabilidad civil", type: "select", options: ["Sí, obligatorio", "Recomendado, no obligatorio", "No exigido"] },
        ],
      },
      {
        id: "plazo",
        title: "Duración, prórrogas y uso",
        description: "Plazo pactado, prórroga obligatoria y destino de la vivienda como residencia habitual.",
        fields: [
          { name: "fecha_inicio", label: "Fecha de inicio", type: "date", required: true },
          { name: "duracion_meses", label: "Duración pactada", type: "select", required: true, options: ["12", "24", "36", "48", "60", "84"], suffix: "meses" },
          { name: "prorroga_obligatoria", label: "Prórroga obligatoria", type: "select", required: true, options: ["Sí, hasta cinco años (7 si el arrendador es persona jurídica)", "No procede por pacto distinto"] },
          { name: "preaviso", label: "Preaviso del arrendatario para no renovar", type: "select", options: ["30 días", "60 días"], required: true },
          { name: "destino", label: "Destino", type: "select", required: true, options: ["Vivienda habitual y permanente", "Vivienda habitual con despacho profesional", "Vivienda habitual de unidad familiar"] },
          { name: "convivientes", label: "Personas que ocuparán la vivienda", type: "text", placeholder: "2 adultos y 1 menor" },
          { name: "mascotas", label: "Mascotas", type: "select", options: ["No permitidas", "Permitidas con autorización", "Permitidas"] },
          { name: "obras", label: "Obras de mejora", type: "select", options: ["No permitidas sin consentimiento escrito", "Permitidas menores sin modificar estructura", "Permitidas según anexo"] },
          { name: "subarriendo", label: "Cesión y subarriendo", type: "select", required: true, options: ["Prohibidos (art. 8 LAU)", "Permitidos con consentimiento escrito del arrendador"] },
          {
            name: "clausulas_adicionales",
            label: "Cláusulas adicionales",
            type: "textarea",
            colSpan: 2,
            help: "Se incorporan como cláusula final del contrato. No pueden contradecir normas imperativas de la LAU.",
          },
          {
            name: "observaciones",
            label: "Observaciones internas (no se imprimen)",
            type: "textarea",
            colSpan: 2,
          },
        ],
      },
    ],
  },
  {
    id: "arrendamiento_temporal",
    label: "Arrendamiento de uso temporal o diferente a vivienda",
    short: "Uso temporal",
    description:
      "Arrendamiento de temporada, por motivo de estudios, trabajo o vacaciones, o de fin distinto a la vivienda. Debe justificar la temporalidad para no quedar sometido al régimen de vivienda habitual.",
    legalBasis: [
      "Ley 29/1994, de 24 de noviembre, de Arrendamientos Urbanos (arts. 3 y 5)",
      "Ley 12/2023, de 24 de mayo, por el derecho a la vivienda",
      "Código Civil (arts. 1542 y siguientes)",
    ],
    badge: "LAU · temporada",
    sections: [
      {
        id: "partes",
        title: "Partes",
        description: "Arrendador y arrendatario del uso temporal o distinto a vivienda.",
        fields: [...party("arrendador", "Arrendador/a"), ...party("arrendatario", "Arrendatario/a")],
      },
      {
        id: "inmueble",
        title: "El inmueble",
        description: "Vivienda o espacio arrendado para un uso concreto y temporal.",
        fields: propertyFields.slice(0, 11),
      },
      {
        id: "temporalidad",
        title: "Justificación de la temporalidad",
        description: "La causa concreta y cierta es lo que separa este contrato de un arrendamiento de vivienda habitual.",
        fields: [
          {
            name: "causa_temporal",
            label: "Causa del arrendamiento",
            type: "select",
            required: true,
            options: ["Temporada vacacional de verano", "Temporada vacacional de invierno", "Desplazamiento temporal por trabajo", "Estudios o prácticas", "Obra o reforma en la vivienda del arrendatario", "Segunda residencia con estancia intermitente", "Uso distinto a vivienda"],
          },
          {
            name: "causa_detalle",
            label: "Explicación de la causa",
            type: "textarea",
            colSpan: 2,
            required: true,
            help: "Describe la circunstancia concreta (contrato de trabajo, matrícula universitaria, reserva, etc.). Se anexan los documentos acreditativos.",
          },
          { name: "uso_distinto", label: "Uso distinto a vivienda (si procede)", type: "text", colSpan: 2, placeholder: "Ej. alojamiento de artistas durante la gira" },
          { name: "fecha_inicio", label: "Fecha de inicio", type: "date", required: true },
          { name: "fecha_fin", label: "Fecha de fin", type: "date", required: true, help: "Máximo doce meses por temporada." },
          { name: "renta_mensual", label: "Renta", type: "money", required: true, suffix: "€" },
          { name: "renta_periodo", label: "Periodicidad del pago", type: "select", required: true, options: ["Mensual", "Total del periodo", "Quincenal", "Semanal"] },
          { name: "fianza_meses", label: "Fianza", type: "select", options: ["1 mes", "2 meses", "No exigida"], required: true },
          { name: "renta_iban", label: "IBAN de pago", type: "iban", required: true, colSpan: 2 },
          { name: "suministros", label: "Suministros", type: "select", options: ["A cargo del arrendatario", "Incluidos en la renta", "Según consumo certificado"] },
          { name: "limpieza", label: "Limpieza final", type: "select", options: ["Incluida", "A cargo del arrendatario", "No procede"] },
          { name: "prorroga_temporal", label: "Prorrogabilidad", type: "select", options: ["No prorrogable", "Prorrogable por acuerdo expreso y por meses completos"], required: true },
          { name: "clausulas_adicionales", label: "Cláusulas adicionales", type: "textarea", colSpan: 2 },
        ],
      },
    ],
  },
  {
    id: "arrendamiento_habitacion",
    label: "Arrendamiento de habitación",
    short: "Habitación",
    description:
      "Alquiler de una habitación dentro de una vivienda compartida, con zonas comunes, servicios, normas de convivencia y fianza propios. No se arrienda la vivienda completa.",
    legalBasis: [
      "Ley 29/1994, de 24 de noviembre, de Arrendamientos Urbanos (arts. 2, 3, 4, 5 y 36)",
      "Ley 12/2023, de 24 de mayo, por el derecho a la vivienda",
      "Código Civil (arts. 1542 y siguientes, arrendamiento de cosas)",
      "Resolución de 18 de diciembre de 2024, del Instituto Nacional de Estadística, por la que se define el índice de referencia para la actualización anual de las rentas (disposición adicional 11.ª LAU)",
      "RGPD (UE) 2016/679 y LOPDGDD 3/2018",
    ],
    badge: "LAU · habitación",
    sections: [
      {
        id: "partes",
        title: "Arrendador y arrendatario",
        description: "Quien arrienda la habitación debe acreditar que puede ceder su uso: propiedad, usufructo o autorización del titular.",
        fields: [
          ...party("arrendador", "Arrendador/a"),
          {
            name: "arrendador_titularidad",
            label: "Título por el que cede la habitación",
            type: "select",
            required: true,
            options: ["Pleno dominio", "Usufructo", "Arrendatario de la vivienda con autorización escrita", "Representación acreditada"],
          },
          ...party("arrendatario", "Arrendatario/a"),
        ],
      },
      {
        id: "habitacion",
        title: "La habitación y la vivienda",
        description: "Se identifica la habitación arrendada y las zonas que se comparten, con su equipamiento y las normas de convivencia.",
        fields: [
          { name: "inmueble_direccion", label: "Dirección de la vivienda", type: "text", required: true, colSpan: 2, placeholder: "Calle Mayor 14, 3º B" },
          { name: "inmueble_cp", label: "Código postal", type: "text", required: true, placeholder: "28013" },
          { name: "inmueble_municipio", label: "Municipio", type: "text", required: true, placeholder: "Madrid" },
          { name: "inmueble_provincia", label: "Provincia", type: "text", required: true, placeholder: "Madrid" },
          {
            name: "inmueble_tipo",
            label: "Tipo de vivienda",
            type: "select",
            required: true,
            options: ["Piso", "Casa", "Ático", "Dúplex", "Loft", "Chalet"],
          },
          { name: "inmueble_refcatastral", label: "Referencia catastral", type: "text", placeholder: "9872023VH5797S0001WX" },
          {
            name: "habitacion_identificacion",
            label: "Habitación arrendada",
            type: "text",
            required: true,
            colSpan: 2,
            placeholder: "Habitación 2, exterior, con ventana al patio",
          },
          { name: "habitacion_superficie", label: "Superficie de la habitación", type: "number", suffix: "m²", placeholder: "12" },
          {
            name: "habitacion_amueblada",
            label: "Amueblada",
            type: "select",
            required: true,
            options: ["Totalmente amueblada y equipada", "Amueblada sin ropa de cama", "Sin amueblar"],
          },
          {
            name: "habitacion_equipamiento",
            label: "Equipamiento incluido",
            type: "textarea",
            colSpan: 2,
            placeholder: "Cama de 135 cm, armario empotrado, escritorio, silla y lámpara",
            help: "Se incorpora al contrato como inventario y sirve para comprobar el estado al devolver la habitación.",
          },
          { name: "zonas_compartidas", label: "Zonas comunes de uso compartido", type: "text", required: true, colSpan: 2, placeholder: "Salón, cocina, baño 1 y lavadero" },
          { name: "banos_compartidos", label: "Baños", type: "select", options: ["1", "2", "3 o más", "Baño de uso privado"] },
          { name: "vivienda_ocupantes", label: "Personas que viven en la vivienda", type: "number", placeholder: "3", help: "Incluido el arrendatario que firma." },
          {
            name: "propietario_reside",
            label: "¿Reside el arrendador en la vivienda?",
            type: "select",
            required: true,
            options: ["No: la vivienda se dedica al alquiler por habitaciones", "Sí: el arrendador reside en la vivienda"],
            help: "Determina el régimen de convivencia y el acceso a las zonas comunes.",
          },
          {
            name: "normas_convivencia",
            label: "Normas de convivencia",
            type: "textarea",
            colSpan: 2,
            placeholder: "Horario de silencio de 23:00 a 8:00, limpieza de zonas comunes por turnos semanales, prohibido fumar en la vivienda",
            help: "Se incorporan como cláusula y como anexo de convivencia.",
          },
          { name: "inmueble_certificado", label: "Certificado de eficiencia energética", type: "select", options: ["A", "B", "C", "D", "E", "F", "G", "En tramitación"] },
        ],
      },
      {
        id: "economia",
        title: "Renta, servicios y fianza",
        description: "Renta de la habitación, qué servicios incluye, reparto de gastos y fianza legal de un mes.",
        fields: [
          { name: "renta_mensual", label: "Renta mensual de la habitación", type: "money", required: true, placeholder: "450", suffix: "€" },
          { name: "renta_dia_pago", label: "Día de pago", type: "select", options: ["1", "5", "10", "15"], required: true },
          { name: "renta_iban", label: "IBAN para el pago de la renta", type: "iban", required: true, colSpan: 2, placeholder: "ES91 2100 0418 4502 0005 1332" },
          { name: "fianza_meses", label: "Fianza legal", type: "select", options: ["1", "2"], required: true, help: "Un mes de renta como fianza legal (art. 36.1 LAU)." },
          { name: "garantia_adicional", label: "Garantía adicional", type: "money", suffix: "€", help: "Solo si se pacta expresamente; se devuelve al finalizar el contrato." },
          {
            name: "servicios_incluidos",
            label: "Servicios incluidos en la renta",
            type: "select",
            required: true,
            options: ["Luz, agua, gas y wifi incluidos en la renta", "Solo agua y wifi incluidos", "Ninguno: se repercuten por consumo", "Incluidos hasta un límite mensual de consumo"],
          },
          { name: "gastos_comunidad", label: "Gastos de comunidad", type: "select", required: true, options: ["A cargo del arrendador (incluidos en la renta)", "A cargo del arrendatario"] },
          { name: "limpieza", label: "Limpieza", type: "select", options: ["Incluida en zonas comunes", "A cargo del arrendatario", "No incluida"] },
          { name: "actualizacion", label: "Actualización anual de la renta", type: "select", required: true, options: ["Índice de referencia (IRA) publicado por el INE", "IPC general", "Sin actualización", "Por acuerdo expreso de las partes"] },
        ],
      },
      {
        id: "plazo",
        title: "Duración, convivencia y uso",
        description: "Plazo, prórroga, preaviso, visitas y normas de uso de la habitación y de las zonas comunes.",
        fields: [
          { name: "fecha_inicio", label: "Fecha de inicio", type: "date", required: true },
          { name: "duracion_meses", label: "Duración pactada", type: "select", required: true, options: ["1", "3", "6", "12"], suffix: "meses" },
          {
            name: "prorroga",
            label: "Prórroga",
            type: "select",
            required: true,
            options: ["Prórroga automática por periodos mensuales hasta doce meses", "Prórroga automática por periodos anuales", "Sin prórroga: finaliza en la fecha pactada"],
          },
          { name: "preaviso", label: "Preaviso para no renovar", type: "select", options: ["15 días", "30 días"], required: true },
          {
            name: "destino",
            label: "Destino",
            type: "select",
            required: true,
            options: ["Vivienda habitual del arrendatario", "Estancia temporal por trabajo o estudios", "Residencia habitual en vivienda compartida"],
          },
          { name: "subarriendo", label: "Cesión y subarriendo", type: "select", required: true, options: ["Prohibido", "Permitido solo con autorización escrita del arrendador"] },
          { name: "visitas", label: "Visitas", type: "select", options: ["Con cita previa y aviso de 24 horas", "Solo en presencia del arrendatario", "No se permiten visitas"] },
          { name: "mascotas", label: "Mascotas", type: "select", options: ["No permitidas", "Permitidas con autorización escrita del arrendador"] },
          { name: "clausulas_adicionales", label: "Cláusulas adicionales", type: "textarea", colSpan: 2, help: "Se incorporan como cláusula final. No pueden contradecir normas imperativas." },
          { name: "observaciones", label: "Observaciones internas (no se imprimen)", type: "textarea", colSpan: 2 },
        ],
      },
    ],
  },
  {
    id: "arras",
    label: "Contrato de arras",
    short: "Arras",
    description:
      "Arras confirmatorias, penitenciales o penales sobre la compraventa futura de una vivienda: asegura el precio, el objeto y el plazo para elevar a escritura pública.",
    legalBasis: [
      "Código Civil (arts. 1445, 1454, 1504 y 1506)",
      "Ley 49/1960, de 21 de julio, de Propiedad Horizontal",
      "Ley 5/2019, de 15 de marzo, reguladora de los contratos de crédito inmobiliario",
      "Ley 12/2023, de 24 de mayo, por el derecho a la vivienda",
    ],
    badge: "Código Civil · compraventa",
    sections: [
      {
        id: "partes",
        title: "Vendedor y comprador",
        description: "Todo desembolso de dinero por el comprador antes de firmar debe documentarse con este contrato y hacerse a una cuenta con IBAN identificado.",
        fields: [
          { name: "vendedor_nombre", label: "Vendedor/a · nombre y apellidos", type: "text", required: true, colSpan: 2 },
          { name: "vendedor_nif", label: "Vendedor/a · NIF", type: "nif", required: true },
          { name: "vendedor_estado_civil", label: "Régimen económico matrimonial", type: "text" },
          { name: "vendedor_domicilio", label: "Vendedor/a · domicilio", type: "text", required: true, colSpan: 2 },
          { name: "vendedor_email", label: "Vendedor/a · email", type: "email", required: true },
          { name: "vendedor_telefono", label: "Vendedor/a · teléfono", type: "tel" },
          { name: "comprador_nombre", label: "Comprador/a · nombre y apellidos", type: "text", required: true, colSpan: 2 },
          { name: "comprador_nif", label: "Comprador/a · NIF", type: "nif", required: true },
          { name: "comprador_estado_civil", label: "Régimen económico matrimonial", type: "text" },
          { name: "comprador_domicilio", label: "Comprador/a · domicilio", type: "text", required: true, colSpan: 2 },
          { name: "comprador_email", label: "Comprador/a · email", type: "email", required: true },
          { name: "comprador_telefono", label: "Comprador/a · teléfono", type: "tel" },
          { name: "comprador_representante", label: "BrickSign no es fedatario público", type: "checkbox", colSpan: 2, help: "BrickSign documenta el acuerdo y las arras; el propietario debe acreditar serlo en el Registro de la Propiedad." },
        ],
      },
      {
        id: "inmueble",
        title: "Inmueble y cargas",
        description: "Descripción del inmueble, cargas, arrendamientos y situación urbanística.",
        fields: [
          ...propertyFields.slice(0, 13),
          { name: "cargas", label: "Cargas, gravámenes y ocupantes", type: "textarea", colSpan: 2, help: "Hipoteca que se cancelerá al alza, arrendamiento vigente, servidumbres, etc." },
        ],
      },
      {
        id: "precio",
        title: "Precio y arras",
        description: "Precio total, importe entregado como arras y forma de pago.",
        fields: [
          { name: "precio_total", label: "Precio total de la compraventa", type: "money", required: true, suffix: "€" },
          { name: "arras_importe", label: "Importe entregado en este acto", type: "money", required: true, suffix: "€" },
          { name: "arras_tipo", label: "Tipo de arras", type: "select", required: true, options: ["Confirmatorias", "Penitenciales", "Penales"] },
          { name: "forma_pago", label: "Forma de pago de las arras", type: "select", required: true, options: ["Transferencia bancaria a cuenta del vendedor", "Cheque nominativo", "Efectivo (límite 1.000 €)"] },
          { name: "cuenta_comprador", label: "IBAN de donde sale el pago", type: "iban", colSpan: 2, required: true },
          { name: "cuenta_vendedor", label: "IBAN de destino", type: "iban", colSpan: 2, required: true },
          { name: "entrega_llaves", label: "Entrega de llaves", type: "select", options: ["En el otorgamiento de la escritura", "En la firma de las arras con acceso provisional"] },
        ],
      },
      {
        id: "plazos",
        title: "Plazos, financiación y consecuencias",
        description: "Fecha límite de otorgamiento de escritura, condición suspensiva de financiación y régimen de incumplimiento.",
        fields: [
          { name: "fecha_limite", label: "Fecha máxima para otorgar la escritura pública", type: "date", required: true },
          { name: "notaria", label: "Notaría prevista", type: "text", placeholder: "Notaría de D. …, Madrid" },
          { name: "financiacion", label: "Condición suspensiva de financiación hipotecaria", type: "select", required: true, options: ["No se pacta", "Se pacta, hasta el 80 % del precio", "Se pacta, hasta el 70 % del precio", "Se pacta, hasta el 100 % del precio"] },
          { name: "plazo_financiacion", label: "Plazo para obtener la financiación", type: "select", options: ["15 días naturales", "30 días naturales", "45 días naturales"], showIf: { field: "financiacion", equals: "Se pacta, hasta el 80 % del precio" } },
          { name: "incumplimiento", label: "Consecuencias del incumplimiento", type: "select", required: true, options: ["Devolución doblada de las arras (art. 1454 CC)", "Pérdida total de las arras", "Indemnización de daños y perjuicios"] },
          { name: "gastos", label: "Gastos e impuestos", type: "select", required: true, options: ["Comprador: ITP/AJD, notaría y registro. Vendedor: plusvalía municipal y certificado energético", "A convenir por las partes"] },
          { name: "clausulas_adicionales", label: "Cláusulas adicionales", type: "textarea", colSpan: 2 },
        ],
      },
    ],
  },
  {
    id: "encargo_venta",
    label: "Encargo de venta (agencia inmobiliaria)",
    short: "Encargo de venta",
    description:
      "Encomienda a una agencia inmobiliaria la comercialización de un inmueble, con precio, honorarios, exclusividad y obligaciones de información.",
    legalBasis: [
      "Código Civil (arts. 1709 y siguientes, contrato de mandato)",
      "Ley 12/2023, de 24 de mayo, por el derecho a la vivienda",
      "Ley 49/1960, de 21 de julio, de Propiedad Horizontal",
      "Ley 3/1991, de 10 de enero, de Competencia Desleal (publicidad de precios)",
      "RGPD (UE) 2016/679 y LOPDGDD 3/2018",
    ],
    badge: "Mandato · comercialización",
    sections: [
      {
        id: "partes",
        title: "Agencia y propietario",
        description: "Datos de la agencia (con su número de registro autonómico cuando sea obligatorio) y del propietario que encarga la venta.",
        fields: [
          { name: "agencia_nombre", label: "Agencia · razón social", type: "text", required: true, colSpan: 2 },
          { name: "agencia_cif", label: "Agencia · CIF", type: "nif", required: true },
          { name: "agencia_registro", label: "Registro autonómico de agentes inmobiliarios", type: "text", placeholder: "Nº de inscripción" },
          { name: "agencia_domicilio", label: "Agencia · domicilio", type: "text", required: true, colSpan: 2 },
          { name: "agencia_email", label: "Agencia · email", type: "email", required: true },
          { name: "agencia_telefono", label: "Agencia · teléfono", type: "tel", required: true },
          { name: "agente_nombre", label: "Agente que atiende el encargo", type: "text", required: true, colSpan: 2 },
          ...party("propietario", "Propietario/a encargante"),
        ],
      },
      {
        id: "inmueble",
        title: "Inmueble y documentación",
        description: "El propietario declara la situación del inmueble y aporta la documentación que la agencia necesita para comercializarlo.",
        fields: [
          ...propertyFields,
          { name: "documentacion", label: "Documentación aportada", type: "select", required: true, options: ["Nota simple, escritura, certificado energético y último recibo de IBI", "Escritura y certificado energético", "Pendiente de aportar (plazo de 10 días)"] },
        ],
      },
      {
        id: "condiciones",
        title: "Precio, honorarios y exclusividad",
        description: "Condiciones económicas del encargo y régimen de exclusiva.",
        fields: [
          { name: "precio_salida", label: "Precio de salida", type: "money", required: true, suffix: "€" },
          { name: "precio_negociable", label: "Margen de negociación autorizado", type: "select", options: ["Sin margen", "Hasta un 3 %", "Hasta un 5 %", "Hasta un 10 %"] },
          { name: "comision_pct", label: "Honorarios de la agencia", type: "number", required: true, suffix: "% + IVA", placeholder: "3" },
          { name: "comision_minimo", label: "Honorarios mínimos", type: "money", suffix: "€" },
          { name: "pagador_comision", label: "¿Quién paga los honorarios?", type: "select", required: true, options: ["El vendedor", "El comprador", "Ambas partes al 50 %", "El vendedor, con devolución si no hay venta"] },
          { name: "exclusiva", label: "Régimen", type: "select", required: true, options: ["Exclusiva", "No exclusiva (varios agentes)", "Exclusiva con penalización por desistimiento"] },
          { name: "plazo_meses", label: "Duración del encargo", type: "select", required: true, options: ["3", "6", "9", "12"], suffix: "meses" },
          { name: "renovacion", label: "Renovación", type: "select", options: ["Prórroga automática por periodos iguales", "Requiere acuerdo escrito", "Finaliza sin prórroga"] },
          { name: "gastos_marketing", label: "Gastos de publicidad y fotografía", type: "select", options: ["A cargo de la agencia", "A cargo del propietario con presupuesto previo"] },
          { name: "visitas", label: "Régimen de visitas", type: "select", options: ["Con cita previa y presencia del propietario", "Con cita previa y llaves en poder de la agencia", "Visitas virtuales y presenciales"] },
          { name: "proteccion_datos", label: "Tratamiento de datos y publicidad", type: "select", required: true, options: ["Autorizado para publicar datos del inmueble, no personales", "Autorizado para publicar datos del inmueble y fotos sin datos personales"] },
          { name: "clausulas_adicionales", label: "Cláusulas adicionales", type: "textarea", colSpan: 2 },
        ],
      },
    ],
  },
];

/**
 * Guarantors and witnesses are optional in every model: they sign with their
 * own link and code, in a final turn shared with the other extra parties.
 */
const EXTRA_PARTIES_SECTION: SectionDef = {
  id: "intervinientes",
  title: "Avalista y testigo (opcional)",
  description:
    "Si hay avalista o testigo, recibe su propio enlace y su código. Firman después de las partes.",
  fields: [
    { name: "avalista_nombre", label: "Avalista · nombre y apellidos", type: "text", colSpan: 2 },
    { name: "avalista_nif", label: "Avalista · NIF / NIE", type: "nif" },
    { name: "avalista_email", label: "Avalista · email", type: "email" },
    { name: "testigo_nombre", label: "Testigo · nombre y apellidos", type: "text", colSpan: 2 },
    { name: "testigo_nif", label: "Testigo · NIF / NIE", type: "nif" },
    { name: "testigo_email", label: "Testigo · email", type: "email" },
  ],
};

/**
 * The territory decides the fianza, the administrative deposit, the cédula and
 * the language rights; it comes right after the parties.
 */
const TERRITORIO_SECTION: SectionDef = {
  id: "territorio",
  title: "Comunidad autónoma y normativa aplicable",
  description:
    "Determina la fianza, el depósito ante la administración, la cédula de habitabilidad y el idioma del contrato.",
  fields: [
    {
      name: "comunidad_autonoma",
      label: "Comunidad autónoma del inmueble",
      type: "select",
      required: true,
      options: VARIANTES_LIST.map((variante) => variante.nombre),
    },
    {
      name: "cedula_habitabilidad",
      label: "Cédula de habitabilidad",
      type: "select",
      required: true,
      options: ["Sí, en vigor", "En trámite", "No dispongo", "No aplica en este territorio"],
      help: "Se comprueba contra la normativa de la comunidad elegida.",
    },
    {
      name: DOC_LANG_FIELD,
      label: "Idioma del contrato y de la firma",
      type: "select",
      required: false,
      options: [...DOC_LANG_OPTIONS],
      help: "El documento y la interfaz de firma se muestran en este idioma. Si no se elige, se usa castellano. La huella SHA-256 se calcula sobre el texto del idioma elegido.",
      colSpan: 2,
    },
  ],
};

/** Optional sections sit right after the parties, before the rest. */
export const CONTRACT_TYPES: ContractTypeDef[] = CONTRACT_TYPES_BASE.map((type) => {
  const sections = [...type.sections];
  if (sections.length) {
    sections.splice(1, 0, TERRITORIO_SECTION);
    sections.splice(2, 0, EXTRA_PARTIES_SECTION);
  }
  return { ...type, sections };
});

export function getContractType(id: string): ContractTypeDef | null {
  return CONTRACT_TYPES.find((type) => type.id === id) ?? null;
}

export function allFields(type: ContractTypeDef): FieldDef[] {
  return type.sections.flatMap((section) => section.fields);
}

export interface ValidationResult {
  errors: Record<string, string>;
  values: Record<string, string>;
  valid: boolean;
}

export function normalizeValues(raw: Record<string, unknown>): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === undefined || value === null) continue;
    const text = Array.isArray(value) ? value.join(", ") : String(value);
    values[key] = text.trim();
  }
  return values;
}

export function isFieldVisible(field: FieldDef, values: Record<string, string>): boolean {
  if (!field.showIf) return true;
  return (values[field.showIf.field] ?? "") === field.showIf.equals;
}

export function validateContract(type: ContractTypeDef, values: Record<string, string>): ValidationResult {
  const errors: Record<string, string> = {};
  for (const field of allFields(type)) {
    if (!isFieldVisible(field, values)) continue;
    const value = values[field.name] ?? "";
    if (field.required && !value) {
      errors[field.name] = "Este campo es obligatorio.";
      continue;
    }
    if (!value) continue;
    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value)) {
      errors[field.name] = "Introduce un email válido.";
    }
    if (field.type === "nif" && !/^[0-9A-Za-z][0-9A-Za-z-]{5,19}$/.test(value)) {
      errors[field.name] = "Introduce un NIF, NIE o CIF válido.";
    }
    if (field.type === "money" || field.type === "number") {
      const numeric = Number(value.replace(/\./g, "").replace(",", "."));
      if (!Number.isFinite(numeric) || numeric < 0) {
        errors[field.name] = "Introduce un importe numérico válido.";
      }
    }
    if (field.type === "date" && Number.isNaN(Date.parse(value))) {
      errors[field.name] = "Introduce una fecha válida.";
    }
    if (field.type === "iban") {
      const clean = value.replace(/\s+/g, "").toUpperCase();
      if (!/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(clean)) {
        errors[field.name] = "Introduce un IBAN válido.";
      }
    }
    if (field.type === "select" && field.options && !field.options.includes(value)) {
      errors[field.name] = "Selecciona una opción válida.";
    }
  }
  if (type.id === "arrendamiento_temporal") {
    const start = values.fecha_inicio;
    const end = values.fecha_fin;
    if (start && end) {
      const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
      if (days <= 0) errors.fecha_fin = "La fecha de fin debe ser posterior al inicio.";
      else if (days > 366) errors.fecha_fin = "Un arrendamiento de temporada no puede superar doce meses (art. 3 LAU).";
    }
  }
  if (type.id === "arras") {
    const price = Number((values.precio_total ?? "").replace(/\./g, "").replace(",", "."));
    const arras = Number((values.arras_importe ?? "").replace(/\./g, "").replace(",", "."));
    if (price > 0 && arras > 0 && arras > price * 0.2) {
      errors.arras_importe = "Las arras no deberían superar el 20 % del precio total.";
    }
  }
  if (type.id === "arrendamiento_vivienda") {
    if (values.duracion_meses && Number(values.duracion_meses) < 12) {
      errors.duracion_meses = "En vivienda habitual la duración mínima pactada es de doce meses.";
    }
    // Art. 36 LAU: una mensualidad de renta en vivienda habitual.
    if (values.fianza_meses && values.fianza_meses !== "1") {
      errors.fianza_meses = "La fianza legal en vivienda habitual es de una mensualidad.";
    }
  }

  // The chosen territory may require the cédula to rent or sell the home.
  const variante = getVariante(values.comunidad_autonoma);
  if (variante?.cedula.exigible && values.cedula_habitabilidad === "No dispongo") {
    errors.cedula_habitabilidad = `En ${variante.nombre} la cédula de habitabilidad es obligatoria para arrendar o transmitir la vivienda.`;
  }

  return { errors, values, valid: Object.keys(errors).length === 0 };
}

/**
 * Un contrato solo se edita mientras nadie tenga un enlace de firma en la mano.
 * Enviada la solicitud, el firmante tiene un código para un texto y una huella
 * concretos: cualquier cambio posterior (el idioma incluido) le enseñaría otro
 * documento. Las firmas ya registradas bloquean igual: su huella quedaría atrás.
 */
export function editBlockedReason(
  contract: { status: string; immutable: number | boolean },
  hasSignatures = false,
): string | null {
  if (contract.immutable || contract.status === "signed") {
    return "Un contrato firmado es inmutable: no se puede editar.";
  }
  if (contract.status === "pending_signature") {
    return "Hay una solicitud de firma enviada: el contrato ya no se puede editar. Para cambiar el texto, cancela el contrato, corrígelo y vuelve a enviarlo.";
  }
  if (hasSignatures) {
    return "El contrato ya tiene firmas registradas: no se puede editar.";
  }
  return null;
}

export function contractTitle(type: ContractTypeDef, values: Record<string, string>): string {
  const place = values.inmueble_municipio || values.inmueble_direccion || "inmueble";
  const tenantName = values.arrendatario_nombre || values.comprador_nombre || values.propietario_nombre;
  const base = `${type.short} · ${place}`;
  const person = tenantName ? ` · ${tenantName.split(" ").slice(0, 2).join(" ")}` : "";
  return `${base}${person}`.slice(0, 90);
}

export function amount(value: string | undefined): number {
  if (!value) return 0;
  const numeric = Number(String(value).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numeric) ? numeric : 0;
}

export function euros(value: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(value);
}

export function longDate(iso: string | undefined): string {
  if (!iso) return "____ de ______________ de ______";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
}

import {
  amount,
  euros,
  longDate,
  type ContractTypeDef,
} from "./contracts";
import {
  arrasClausesCa,
  encargoClausesCa,
  habitacionClausesCa,
  propertyDescriptionCa,
  roomDescriptionCa,
  temporalClausesCa,
  viviendaClausesCa,
} from "./contract-doc-ca";
import {
  arrasClausesEn,
  encargoClausesEn,
  habitacionClausesEn,
  propertyDescriptionEn,
  roomDescriptionEn,
  temporalClausesEn,
  viviendaClausesEn,
} from "./contract-doc-en";
import { longDateFor } from "./contract-doc-kit";
import { comunidadLabel, DOC_LOCALE, docLang, docTitle, type DocLang } from "./doc-lang";
import { localizePhrase } from "./doc-values";
import { TERMS } from "./i18n-terms";
import { evidenceTimestamp, type EvidenceTimestamp } from "./signature-evidence";
import type { SignatureRow } from "./tenant-db";
import type { TenantRow } from "./tenants";
import { getVariante } from "./variantes";

const SHELL = {
  es: {
    reference: "Referencia:",
    generated: "Fecha de generación:",
    place: "Lugar:",
    reunited: "Reunidos",
    intro: (place: string, date: string) => `En ${place}, a ${date}, comparecen:`,
    intervene:
      "Las partes se reconocen mutuamente capacidad legal suficiente para contratar y obligarse, y así lo manifiestan, y convienen las siguientes",
    stipulations: "Estipulaciones",
    expositiva: "Expositiva",
    property: "Inmueble",
    roomProperty: "Vivienda y habitación",
    territoryNumber: "Autonómica",
    territoryTitle: (name: string) => `Régimen aplicable en ${name}`,
    additionalNumber: "Adicional",
    additionalTitle: "Cláusulas adicionales pactadas",
    annexLegal: "Anexo · Normativa de referencia",
    legalNote:
      "Textos consolidados disponibles en el Boletín Oficial del Estado (www.boe.es). BrickSign incorpora las referencias normativas y mantiene el texto actualizado; el documento debe revisarse por un profesional cuando el caso lo requiera.",
    signatures: "Firmas",
    signatureIntro:
      "Y en prueba de conformidad, las partes firman el presente documento por medios electrónicos, en el lugar y fecha indicados.",
    sealTitle: "Sello de firma electrónica BrickSign",
    sealBody: (code: string, url: string, kid: string) =>
      `<p>Código de verificación: <strong>${esc(code)}</strong> · Verificable en ${esc(url)}</p>
    <p>Firma electrónica avanzada (art. 26 eIDAS) generada por la plataforma con criptografía ECDSA P-256 sobre la huella SHA-256 del documento, cadena de firmas y marca de tiempo. Clave pública de firma: <code>${esc(kid)}</code>. La huella y las firmas pueden comprobarse en el enlace de verificación; cualquier cambio en el documento invalida el sello.</p>`,
    footerGenerated: (tenantName: string, contractId: string) =>
      `Documento generado con BrickSign · ${esc(tenantName)} · ${esc(contractId)}`,
    footerHash:
      "Huella de integridad del documento calculada con SHA-256. Cualquier modificación posterior invalida la firma.",
  },
  ca: {
    reference: "Referència:",
    generated: "Data de generació:",
    place: "Lloc:",
    reunited: "Reunits",
    intro: (place: string, date: string) => `A ${place}, el ${date}, compareixen:`,
    intervene:
      "Les parts es reconeixen mútuament capacitat legal suficient per contractar i obligar-se, i així ho manifesten, i convinguen les estipulacions següents",
    stipulations: "Estipulacions",
    expositiva: "Expositiva",
    property: "Immoble",
    roomProperty: "Habitatge i habitació",
    territoryNumber: "Autonòmica",
    territoryTitle: (name: string) => `Règim aplicable a ${name}`,
    additionalNumber: "Addicional",
    additionalTitle: "Clàusules addicionals pactades",
    annexLegal: "Annex · Normativa de referència",
    legalNote:
      "Textos consolidats disponibles al Butlletí Oficial de l'Estat (www.boe.es). BrickSign incorpora les referències normatives i manté el text actualitzat; el document ha de ser revisat per un professional quan el cas ho requereixi.",
    signatures: "Signatures",
    signatureIntro:
      "I en prova de conformitat, les parts signen aquest document per mitjans electrònics, al lloc i la data indicats.",
    sealTitle: "Segell de signatura electrònica BrickSign",
    sealBody: (code: string, url: string, kid: string) =>
      `<p>Codi de verificació: <strong>${esc(code)}</strong> · Verificable a ${esc(url)}</p>
    <p>Signatura electrònica avançada (art. 26 eIDAS) generada per la plataforma amb criptografia ECDSA P-256 sobre l'empremta SHA-256 del document, la cadena de signatures i la marca de temps. Clau pública de signatura: <code>${esc(kid)}</code>. L'empremta i les signatures es poden comprovar a l'enllaç de verificació; qualsevol canvi al document invalida el segell.</p>`,
    footerGenerated: (tenantName: string, contractId: string) =>
      `Document generat amb BrickSign · ${esc(tenantName)} · ${esc(contractId)}`,
    footerHash:
      "Empremta d'integritat del document calculada amb SHA-256. Qualsevol modificació posterior invalida la signatura.",
  },
  en: {
    reference: "Reference:",
    generated: "Generated on:",
    place: "Place:",
    reunited: "Appearing",
    intro: (place: string, date: string) => `In ${place}, on ${date}, the following appear:`,
    intervene:
      "The parties mutually recognise that they have sufficient legal capacity to contract and be bound, and so declare, and agree as follows",
    stipulations: "Stipulations",
    expositiva: "Recital",
    property: "Property",
    roomProperty: "Dwelling and room",
    territoryNumber: "Regional",
    territoryTitle: (name: string) => `Rules applicable in ${name}`,
    additionalNumber: "Additional",
    additionalTitle: "Additional agreed clauses",
    annexLegal: "Annex · Legal references",
    legalNote:
      "Consolidated texts are available from the Spanish Official State Gazette (www.boe.es). BrickSign includes the legal references and keeps the text up to date; the document should be reviewed by a professional where the case requires it.",
    signatures: "Signatures",
    signatureIntro:
      "In witness whereof, the parties sign this document electronically at the place and date indicated.",
    sealTitle: "BrickSign electronic signature seal",
    sealBody: (code: string, url: string, kid: string) =>
      `<p>Verification code: <strong>${esc(code)}</strong> · Verifiable at ${esc(url)}</p>
    <p>Advanced electronic signature (art. 26 eIDAS) generated by the platform using ECDSA P-256 cryptography over the SHA-256 fingerprint of the document, the signature chain and the timestamp. Signing public key: <code>${esc(kid)}</code>. The fingerprint and signatures can be checked at the verification link; any change to the document invalidates the seal.</p>`,
    footerGenerated: (tenantName: string, contractId: string) =>
      `Document generated with BrickSign · ${esc(tenantName)} · ${esc(contractId)}`,
    footerHash:
      "Document integrity fingerprint calculated with SHA-256. Any subsequent modification invalidates the signature.",
  },
} as const;

const PARTY_COPY = {
  es: {
    nif: `con ${TERMS.es.nif}`,
    address: "con domicilio en",
    phone: ", teléfono",
    email: ", y correo electrónico",
  },
  ca: {
    nif: `amb ${TERMS.ca.nif}`,
    address: "amb domicili a",
    phone: ", telèfon",
    email: ", i correu electrònic",
  },
  en: {
    nif: `with ${TERMS.en.nif}`,
    address: "resident at",
    phone: ", telephone",
    email: ", and email",
  },
} as const;

const ROLE_LABEL: Record<Exclude<DocLang, "es">, Record<string, string>> = {
  ca: {
    "Arrendador/a": "Arrendador/a",
    "Arrendatario/a": "Arrendatari/ària",
    "Segundo arrendatario/a": "Segon arrendatari/ària",
    "Vendedor/a": "Venedor/a",
    "Comprador/a": "Comprador/a",
    "Propietario/a": "Propietari/ària",
    "El avalista": "L'avalista",
    "El testigo/a": "El testimoni",
    "El arrendador/a": "L'arrendador/a",
    "El arrendatario/a": "L'arrendatari/ària",
    "El segundo arrendatario/a": "El segon arrendatari/ària",
    "El vendedor/a": "El venedor/a",
    "El comprador/a": "El comprador/a",
    "Por la agencia": "Per l'agència",
    "El propietario/a": "El propietari/ària",
    Agencia: "Agència",
  },
  en: {
    "Arrendador/a": "Landlord",
    "Arrendatario/a": "Tenant",
    "Segundo arrendatario/a": "Second tenant",
    "Vendedor/a": "Seller",
    "Comprador/a": "Purchaser",
    "Propietario/a": "Owner",
    "El avalista": "Guarantor",
    "El testigo/a": "Witness",
    "El arrendador/a": "The landlord",
    "El arrendatario/a": "The tenant",
    "El segundo arrendatario/a": "The second tenant",
    "El vendedor/a": "The seller",
    "El comprador/a": "The purchaser",
    "Por la agencia": "For the agency",
    "El propietario/a": "The owner",
    Agencia: "Agency",
  },
};

function roleLabel(lang: Exclude<DocLang, "es">, role: string): string {
  return ROLE_LABEL[lang][role] ?? role;
}

function esc(value: string | undefined | null): string {
  if (!value) return "________";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function optional(value: string | undefined | null, fallback = ""): string {
  return value ? esc(value) : fallback;
}

function textOr(value: string | undefined, fallback: string): string {
  return value && value.trim() ? esc(value) : fallback;
}

interface RenderOptions {
  type: ContractTypeDef;
  values: Record<string, string>;
  tenant: TenantRow;
  contractId: string;
  createdAt: string;
  signatures: SignatureRow[];
  seal?: { code: string; url: string; kid?: string | null; createdAt?: string } | null;
}

function partiesBlock(values: Record<string, string>, rows: Array<[string, string[]]>) {
  return rows
    .map(([label, fields]) => {
      const [nameKey, nifKey, domicileKey, contactKey] = fields;
      const name = values[nameKey];
      const nif = values[nifKey];
      const domicile = values[domicileKey];
      const contact = values[contactKey] ?? "";
      return `
        <div class="party">
          <p class="party-role">${esc(label)}</p>
          <p><strong>${esc(name || "________________")}</strong>, con NIF/NIE ${esc(nif || "____________")},
          ${values[`${nameKey.split("_")[0]}_estado_civil`] ? `${esc(values[`${nameKey.split("_")[0]}_estado_civil`])}, ` : ""}
          con domicilio en ${esc(domicile || "________________________________")}${
            values[`${nameKey.split("_")[0]}_telefono`]
              ? `, teléfono ${esc(values[`${nameKey.split("_")[0]}_telefono`])}`
              : ""
          }${contact ? `, y correo electrónico ${esc(contact)}` : ""}.</p>
        </div>`;
    })
    .join("");
}

function clause(n: number | string, title: string, body: string): string {
  return `<section class="clause"><h3>${n}. ${esc(title)}</h3><p>${body}</p></section>`;
}

function propertyDescription(values: Record<string, string>): string {
  const extras = [
    values.inmueble_superficie ? `${esc(values.inmueble_superficie)} m² construidos` : "",
    values.inmueble_habitaciones ? `${esc(values.inmueble_habitaciones)} habitaciones` : "",
    values.inmueble_banos ? `${esc(values.inmueble_banos)} baños` : "",
    values.inmueble_amueblado ? esc(values.inmueble_amueblado).toLowerCase() : "",
    values.inmueble_certificado ? `certificado de eficiencia energética ${esc(values.inmueble_certificado)}` : "",
  ].filter(Boolean);

  return `<strong>${esc(values.inmueble_tipo || "Inmueble")}</strong> situado en ${esc(
    values.inmueble_direccion || "________________________________",
  )}, ${esc(values.inmueble_cp || "_____")} ${esc(values.inmueble_municipio || "__________")} (${
    values.inmueble_provincia ? esc(values.inmueble_provincia) : "__________"
  })${extras.length ? `, de ${extras.join(", ")}` : ""}.${
    values.inmueble_refcatastral
      ? ` Referencia catastral: <strong>${esc(values.inmueble_refcatastral)}</strong>.`
      : ""
  }${
    values.inmueble_registro
      ? ` Inscrito en el Registro de la Propiedad: ${esc(values.inmueble_registro)}.`
      : ""
  }${
    values.inmueble_anexos ? ` Se incluyen como anexos: ${esc(values.inmueble_anexos)}.` : ""
  }${
    values.inmueble_propiedad_horizontal === "Sí"
      ? " El inmueble forma parte de un edificio sujeto al régimen de propiedad horizontal, siendo de aplicación la Ley 49/1960, de 21 de julio, de Propiedad Horizontal y los estatutos de la comunidad, que el arrendatario/adquirente declara conocer."
      : ""
  }`;
}

function roomDescription(values: Record<string, string>): string {
  const shared = [
    values.zonas_compartidas ? `zonas comunes: ${esc(values.zonas_compartidas)}` : "",
    values.banos_compartidos ? `baños: ${esc(values.banos_compartidos.toLowerCase())}` : "",
    values.vivienda_ocupantes ? `ocupada por ${esc(values.vivienda_ocupantes)} personas` : "",
    values.habitacion_amueblada ? esc(values.habitacion_amueblada).toLowerCase() : "",
    values.habitacion_superficie ? `${esc(values.habitacion_superficie)} m²` : "",
  ].filter(Boolean);

  return `<strong>Una habitación</strong>${
    values.habitacion_identificacion ? ` (${esc(values.habitacion_identificacion)})` : ""
  } integrada en una vivienda ${esc(values.inmueble_tipo || "").toLowerCase()} situada en ${esc(
    values.inmueble_direccion || "________________________________",
  )}, ${esc(values.inmueble_cp || "_____")} ${esc(values.inmueble_municipio || "__________")} (${
    values.inmueble_provincia ? esc(values.inmueble_provincia) : "__________"
  })${shared.length ? `, de ${shared.join(", ")}` : ""}.${
    values.habitacion_equipamiento
      ? ` La habitación se entrega con el siguiente equipamiento: ${esc(values.habitacion_equipamiento)}.`
      : ""
  }${values.inmueble_refcatastral ? ` Referencia catastral de la vivienda: <strong>${esc(values.inmueble_refcatastral)}</strong>.` : ""}${
    values.propietario_reside && values.propietario_reside.startsWith("Sí")
      ? " El arrendador reside en la vivienda y comparte con el arrendatario las zonas comunes."
      : " El arrendador no reside en la vivienda, que se dedica al alquiler por habitaciones."
  }`;
}

function habitacionClauses(v: Record<string, string>): string {
  const renta = euros(amount(v.renta_mensual));
  const fianza = euros(amount(v.renta_mensual) * Number(v.fianza_meses || 1));
  return [
    clause(
      "Primera",
      "Objeto",
      `El arrendador cede al arrendatario el uso de la habitación descrita en el expositivo, junto con el derecho de uso de las zonas comunes indicadas, para <strong>${textOr(
        v.destino,
        "vivienda habitual",
      ).toLowerCase()}</strong>. El objeto del contrato es únicamente la habitación y el uso compartido de las zonas comunes, no la totalidad de la vivienda. La habitación se entrega en buen estado de conservación, limpia y con el equipamiento inventariado, que el arrendatario declara recibir.`,
    ),
    clause(
      "Segunda",
      "Duración y prórroga",
      `El arrendamiento se pacta por <strong>${textOr(v.duracion_meses, "12")} meses</strong> desde el ${longDate(
        v.fecha_inicio,
      )}, con la siguiente previsión de continuación: <strong>${textOr(
        v.prorroga,
        "prórroga mensual",
      ).toLowerCase()}</strong>. Para no renovar, cualquiera de las partes lo comunicará por escrito con un preaviso de ${textOr(
        v.preaviso,
        "30 días",
      )}. Al finalizar, el arrendatario devolverá la habitación y las llaves en el mismo estado en que la recibió, salvo el deterioro por uso ordinario.`,
    ),
    clause(
      "Tercera",
      "Renta y actualización",
      `La renta mensual es de <strong>${renta}</strong>, pagadera por mensualidades anticipadas en los ${textOr(
        v.renta_dia_pago,
        "primeros cinco",
      )} días de cada mes mediante transferencia a la cuenta <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>. La renta se actualizará conforme a: <strong>${textOr(
        v.actualizacion,
        "el índice de referencia aplicable",
      )}</strong>, sin superar los límites legales vigentes. El impago de una mensualidad o de las cantidades asimiladas faculta al arrendador para resolver el contrato.`,
    ),
    clause(
      "Cuarta",
      "Servicios, suministros y gastos",
      `Los servicios y suministros se ajustan a lo siguiente: <strong>${textOr(
        v.servicios_incluidos,
        "según lo pactado",
      ).toLowerCase()}</strong>. Los gastos de comunidad serán <strong>${textOr(
        v.gastos_comunidad,
        "a cargo del arrendador",
      ).toLowerCase()}</strong>. Limpieza: <strong>${textOr(v.limpieza, "no incluida").toLowerCase()}</strong>. El arrendatario responde del consumo extraordinario derivado de un uso anormal y del coste de los desperfectos que cause en las zonas comunes.`,
    ),
    clause(
      "Quinta",
      "Fianza y garantías",
      `El arrendatario entrega en este acto <strong>${fianza}</strong> como fianza equivalente a ${textOr(
        v.fianza_meses,
        "1",
      )} mensualidad(es) de renta, que se depositará en el organismo autonómico cuando la normativa lo exija y se restituirá a la finalización del contrato tras comprobar el estado de la habitación y el pago de los servicios.${
        v.garantia_adicional
          ? ` Se pacta además una garantía adicional de ${euros(amount(v.garantia_adicional))}, con la misma finalidad.`
          : ""
      }`,
    ),
    clause(
      "Sexta",
      "Convivencia y zonas comunes",
      `Las partes se obligan a respetar las normas de convivencia${
        v.normas_convivencia ? `: <em>${esc(v.normas_convivencia).replace(/\n/g, "<br/>")}</em>` : " vigentes en la vivienda"
      }. El arrendatario usará las zonas comunes con respeto a los demás ocupantes, mantendrá la limpieza de lo que use y no perturbará el descanso. Visitas: <strong>${textOr(
        v.visitas,
        "con cita previa",
      ).toLowerCase()}</strong>. El arrendatario no podrá cambiar el uso de la habitación ni instalarse en otras habitaciones o estancias no arrendadas.`,
    ),
    clause(
      "Séptima",
      "Conservación, obras y responsabilidad",
      `El arrendador responde de las reparaciones necesarias para mantener la vivienda y la habitación en condiciones de habitabilidad; el arrendatario, de las pequeñas reparaciones por uso ordinario y de los daños causados por él o sus invitados. No se realizarán obras que modifiquen la configuración de la habitación o de las zonas comunes sin consentimiento escrito del arrendador. El arrendatario permitirá el acceso para reparaciones y visitas de mantenimiento con aviso previo.`,
    ),
    clause(
      "Octava",
      "Cesión, subarriendo y mascotas",
      `La cesión y el subarriendo quedan <strong>${textOr(
        v.subarriendo,
        "prohibidos",
      ).toLowerCase()}</strong>. Las mascotas: <strong>${textOr(
        v.mascotas,
        "no permitidas",
      ).toLowerCase()}</strong>. El arrendatario no podrá alojar de forma permanente a personas distintas de las que constan en el contrato sin autorización escrita.`,
    ),
    clause(
      "Novena",
      "Resolución y extinción",
      `Son causas de resolución la falta de pago de la renta o de la fianza, el uso distinto del pactado, los daños graves en la habitación o en las zonas comunes, las conductas que impidan la convivencia y las demás previstas en la ley. La parte que resuelva lo comunicará por escrito de forma fehaciente, con la antelación pactada, y se liquidarán las cantidades debidas.`,
    ),
    clause(
      "Décima",
      "Legislación aplicable y jurisdicción",
      `Este contrato se rige por la Ley 29/1994, de Arrendamientos Urbanos, y supletoriamente por el Código Civil, sin perjuicio de las normas imperativas que resulten de aplicación y de la normativa autonómica de vivienda. Las partes se someten a los Juzgados y Tribunales del lugar de la vivienda, con renuncia a cualquier otro fuero.`,
    ),
  ].join("");
}

function viviendaClauses(v: Record<string, string>): string {
  const renta = euros(amount(v.renta_mensual));
  const fianza = euros(amount(v.renta_mensual) * Number(v.fianza_meses || 1));
  const total = Number(v.duracion_meses || 12);
  return [
    clause(
      "Primera",
      "Objeto",
      `El arrendador cede al arrendatario el uso de la vivienda descrita en la estipulación anterior, destinada a <strong>${textOr(
        v.destino,
        "vivienda habitual y permanente",
      )}</strong>, con exclusión de cualquier otro uso. La vivienda se entrega en buen estado de conservación y habitabilidad, con la cédula de habitabilidad o licencia equivalente cuando la normativa autonómica lo exija, y con el certificado de eficiencia energética registrado.`,
    ),
    clause(
      "Segunda",
      "Duración",
      `El arrendamiento se pacta por un plazo de <strong>${total} meses</strong>, contados desde el ${longDate(
        v.fecha_inicio,
      )}. Si el arrendador es persona física, el contrato se prorrogará obligatoriamente por plazos anuales hasta alcanzar cinco años; si es persona jurídica, hasta siete años (arts. 9.1 y 9.2 LAU). El arrendatario podrá desistir del contrato una vez transcurridos seis meses, comunicándolo con ${textOr(
        v.preaviso,
        "30 días",
      )} de antelación.`,
    ),
    clause(
      "Tercera",
      "Renta",
      `La renta mensual es de <strong>${renta}</strong>, pagadera por mensualidades anticipadas, en los ${textOr(
        v.renta_dia_pago,
        "primeros cinco",
      )} días de cada mes, mediante transferencia a la cuenta <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>, sin que la entrega de recibos sea requisito para el pago. El retraso en el pago devengará el interés legal y, en su caso, el interés de demora pactado, sin perjuicio de la facultad resolutoria del arrendador (art. 27 LAU).`,
    ),
    clause(
      "Cuarta",
      "Actualización de la renta",
      `La renta se actualizará anualmente conforme a: <strong>${textOr(
        v.actualizacion,
        "el índice de referencia aplicable",
      )}</strong>. La revisión se notificará por escrito con el nuevo importe y la fecha de efecto, sin que pueda superar los límites legales vigentes, en particular los establecidos por la Ley 12/2023, de 24 de mayo, por el derecho a la vivienda y la disposición adicional única del Real Decreto-ley 7/2019 en los supuestos en que resulte aplicable.`,
    ),
    clause(
      "Quinta",
      "Fianza y garantías",
      `El arrendatario entrega en este acto la cantidad de <strong>${fianza}</strong> como fianza legal equivalente a ${textOr(
        v.fianza_meses,
        "1",
      )} mensualidad(es) de renta, que será depositada en el organismo autonómico correspondiente cuando la normativa lo exija y restituida a la finalización del contrato en el plazo legal de un mes (art. 36 LAU).${
        v.garantia_adicional
          ? ` Se pacta además una garantía adicional de ${euros(amount(v.garantia_adicional))}, sujeta al límite legal de dos mensualidades.`
          : ""
      }`,
    ),
    clause(
      "Sexta",
      "Suministros y gastos",
      `Los suministros de luz, agua, gas y basuras se satisfarán conforme a lo siguiente: <strong>${textOr(
        v.suministros,
        "a cargo del arrendatario",
      )}</strong>. Los gastos ordinarios de la comunidad de propietarios serán <strong>${textOr(
        v.gastos_comunidad,
        "a cargo del arrendador",
      ).toLowerCase()}</strong> y el Impuesto sobre Bienes Inmuebles y las tasas municipales, <strong>${textOr(
        v.ibi,
        "a cargo del arrendador",
      ).toLowerCase()}</strong>. Las obras de conservación y las reparaciones necesarias para mantener la vivienda habitable son a cargo del arrendador (art. 21 LAU); las pequeñas reparaciones por uso ordinario corresponden al arrendatario (art. 21.4 LAU).`,
    ),
    clause(
      "Séptima",
      "Convivencia, obras, cesión y mascotas",
      `La vivienda se ocupará por ${textOr(
        v.convivientes,
        "las personas firmantes",
      )}. Las obras de mejora: <strong>${textOr(
        v.obras,
        "no permitidas sin consentimiento escrito",
      ).toLowerCase()}</strong>. La cesión y el subarriendo quedan <strong>${textOr(
        v.subarriendo,
        "prohibidos",
      ).toLowerCase()}</strong>. Las mascotas: <strong>${textOr(
        v.mascotas,
        "no permitidas",
      ).toLowerCase()}</strong>. El arrendatario se obliga a respetar el régimen de propiedad horizontal, las ordenanzas municipales y las normas de convivencia comunitaria.`,
    ),
    clause(
      "Octava",
      "Obligaciones de las partes",
      `El arrendador entrega la vivienda con las instalaciones y servicios funcionando y responde de los vicios ocultos. El arrendatario se obliga a destinar la vivienda al uso pactado, a mantenerla en buen estado, a devolverla al término del contrato, a consentir las obras de conservación y a no realizar obras que modifiquen la configuración del inmueble sin consentimiento escrito. El arrendatario ${
        v.seguro_arrendatario === "Sí, obligatorio"
          ? "contratará y mantendrá un seguro de contenido y responsabilidad civil que deberá aportar al arrendador"
          : "podrá contratar voluntariamente un seguro de contenido y responsabilidad civil"
      }.`,
    ),
    clause(
      "Novena",
      "Resolución y extinción",
      `Son causas de resolución las previstas en el art. 35 LAU, en particular la falta de pago de la renta o de las cantidades asimiladas, la infracción del destino pactado y las conductas contrarias a la convivencia, así como el resto de causas del art. 27 y de la normativa aplicable. La resolución se comunicará de forma fehaciente y con la antelación legalmente prevista.`,
    ),
    clause(
      "Décima",
      "Jurisdicción y fuero",
      `Las partes se someten a los Juzgados y Tribunales del lugar del inmueble, con renuncia expresa a cualquier otro fuero, y a la legislación española. Antes de acudir a la vía judicial podrán someter sus controversias a mediación o arbitraje de consumo cuando proceda.`,
    ),
  ].join("");
}

function temporalClauses(v: Record<string, string>): string {
  return [
    clause(
      "Primera",
      "Objeto y causa de la temporalidad",
      `El arrendador cede al arrendatario el uso de la vivienda identificada en el expositivo por un tiempo determinado y para un uso concreto: <strong>${textOr(
        v.causa_temporal,
        "uso temporal",
      )}</strong>. Las partes hacen constar de forma expresa la causa que justifica la temporalidad: <em>${textOr(
        v.causa_detalle,
        "________________________________",
      )}</em>, que constituye el motivo determinante del contrato y no una vivienda habitual. El arrendatario declara que no residirá de forma permanente en la vivienda y que dispone de otra vivienda habitual.${
        v.uso_distinto ? ` Uso distinto a vivienda pactado: ${esc(v.uso_distinto)}.` : ""
      }`,
    ),
    clause(
      "Segunda",
      "Duración",
      `El arrendamiento se pacta desde el ${longDate(v.fecha_inicio)} hasta el ${longDate(
        v.fecha_fin,
      )}, sin que su duración pueda superar doce meses por temporada. El contrato se extinguirá automáticamente al vencimiento, sin prórroga forzosa ni tácita reconducción, salvo acuerdo expreso y escrito de las partes: <strong>${textOr(
        v.prorroga_temporal,
        "no prorrogable",
      ).toLowerCase()}</strong>.`,
    ),
    clause(
      "Tercera",
      "Renta y fianza",
      `La renta es de <strong>${euros(amount(v.renta_mensual))}</strong> con periodicidad <strong>${textOr(
        v.renta_periodo,
        "mensual",
      ).toLowerCase()}</strong>, pagadera por anticipado en la cuenta <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>. Se entrega una fianza de <strong>${textOr(
        v.fianza_meses,
        "1 mes",
      )}</strong> de renta, que responde del cumplimiento de las obligaciones y se devuelve una vez comprobado el estado de la vivienda y el pago de los suministros.`,
    ),
    clause(
      "Cuarta",
      "Suministros, limpieza y conservación",
      `Suministros: <strong>${textOr(v.suministros, "a cargo del arrendatario").toLowerCase()}</strong>. Limpieza final: <strong>${textOr(
        v.limpieza,
        "a cargo del arrendatario",
      ).toLowerCase()}</strong>. El arrendatario responde de los desperfectos que excedan del deterioro por uso ordinario y devolverá las llaves y todos los accesos el último día del plazo.`,
    ),
    clause(
      "Quinta",
      "Naturaleza y normativa aplicable",
      `El presente contrato se rige por la Ley 29/1994, de Arrendamientos Urbanos, en su régimen de arrendamiento para uso distinto del de vivienda (art. 3 LAU), y supletoriamente por el Código Civil. Las partes declaran conocer que este régimen no prevé prórroga obligatoria para el arrendador ni derecho de adquisición preferente, y que la vivienda no constituye la residencia habitual del arrendatario.`,
    ),
    clause(
      "Sexta",
      "Jurisdicción",
      `Las partes se someten a los Juzgados y Tribunales del lugar del inmueble.`,
    ),
  ].join("");
}

function arrasClauses(v: Record<string, string>): string {
  const tipo = v.arras_tipo || "penitenciales";
  const consequence =
    v.incumplimiento === "Pérdida total de las arras"
      ? "el incumplimiento del comprador determinará la pérdida de la cantidad entregada en concepto de arras, y el del vendedor obligará a la devolución de la misma cantidad"
      : v.incumplimiento === "Indemnización de daños y perjuicios"
        ? "el incumplimiento faculta a la parte cumplidora para reclamar los daños y perjuicios causados, con imputación del importe entregado"
        : "si el comprador incumple perderá el importe entregado y, si incumple el vendedor, deberá devolverlo duplicado (art. 1454 del Código Civil)";
  return [
    clause(
      "Primera",
      "Objeto del contrato",
      `El vendedor se compromete a transmitir al comprador el pleno dominio del inmueble descrito en el expositivo, libre de cargas distintas de las expresamente relacionadas, y el comprador se compromete a adquirirlo en las condiciones que aquí se pactan.`,
    ),
    clause(
      "Segunda",
      "Precio",
      `El precio total de la compraventa se fija en <strong>${euros(
        amount(v.precio_total),
      )}</strong>, que el comprador abonará en el momento del otorgamiento de la escritura pública, una vez descontada la cantidad entregada en concepto de arras.`,
    ),
    clause(
      "Tercera",
      "Cantidad entregada",
      `En este acto el comprador entrega al vendedor <strong>${euros(
        amount(v.arras_importe),
      )}</strong> mediante ${textOr(
        v.forma_pago,
        "transferencia bancaria",
      ).toLowerCase()}, desde la cuenta ${textOr(v.cuenta_comprador, "________")} a la cuenta ${textOr(
        v.cuenta_vendedor,
        "________",
      )}, sirviendo el resguardo de la transferencia como justificante. Las partes califican esta entrega como <strong>arras ${esc(
        tipo.toLowerCase(),
      )}</strong>=${
        tipo === "Confirmatorias"
          ? " cantidades entregadas a cuenta que confirman la compraventa y se deducen del precio, sin facultar el desistimiento"
          : tipo === "Penitenciales"
            ? " cantidades que permiten a cualquiera de las partes desistir del contrato, con las consecuencias del art. 1454 del Código Civil"
            : " cantidades que garantizan el cumplimiento y que se imputarán al precio como parte del mismo"
      }.`,
    ),
    clause(
      "Cuarta",
      "Plazo para la escritura pública",
      `Las partes se obligan a otorgar la escritura pública de compraventa en el plazo máximo que finaliza el ${longDate(
        v.fecha_limite,
      )}, ante notario ${textOr(
        v.notaria,
        "del municipio del inmueble",
      )}. El comprador asumirá los gastos de notaría e inscripción y el impuesto de transmisiones patrimoniales o IVA/AJD según proceda; el vendedor asumirá la plusvalía municipal y el resto de gastos que le correspondan.`,
    ),
    clause(
      "Quinta",
      "Financiación",
      v.financiacion && v.financiacion !== "No se pacta"
        ? `El contrato queda sometido a la condición suspensiva de que el comprador obtenga financiación hipotecaria en <strong>${esc(
            v.financiacion,
          )}</strong> del precio, en un plazo de ${textOr(
            v.plazo_financiacion,
            "30 días naturales",
          )}, en los términos de la Ley 5/2019, de 15 de marzo, reguladora de los contratos de crédito inmobiliario. Si la financiación denegada se acredita documentalmente dentro de plazo, el contrato quedará sin efecto y las arras se devolverán al comprador.`
        : "El comprador renuncia al beneficio de excusión y no condiciona la compraventa a la obtención de financiación ajena, manifestando tener capacidad para abonar el precio íntegro.",
    ),
    clause(
      "Sexta",
      "Cargas, estado y propiedad horizontal",
      `El vendedor declara que el inmueble se encuentra libre de cargas, arrendamientos y ocupantes salvo las expresamente relacionadas en el expositivo, y que las cuotas de comunidad y recibos están al corriente, aportando certificación de la administración. ${
        v.inmueble_propiedad_horizontal === "Sí"
          ? "El inmueble está sujeto al régimen de propiedad horizontal (Ley 49/1960, de 21 de julio) y se adjuntará la nota simple registral y los estatutos comunitarios."
          : ""
      } El comprador declara conocer el estado del inmueble y aceptarlo en la forma en que se entrega.`,
    ),
    clause(
      "Séptima",
      "Incumplimiento",
      `En caso de incumplimiento del plazo o de las obligaciones asumidas, ${consequence}. Las partes podrán además reclamar la ejecución forzosa del contrato conforme al art. 1504 del Código Civil cuando proceda.`,
    ),
    clause(
      "Octava",
      "Impuestos y forma",
      `La compraventa se documentará en escritura pública e inscripción en el Registro de la Propiedad. Las partes declaran que los datos y documentos aportados son veraces y que este contrato recoge su voluntad completa, sin otras condiciones que las aquí escritas. Las partes se someten a los Juzgados y Tribunales del lugar del inmueble.`,
    ),
  ].join("");
}

function encargoClauses(v: Record<string, string>): string {
  const comision = v.comision_pct ? `${esc(v.comision_pct)} %` : "3 %";
  return [
    clause(
      "Primera",
      "Encargo y objeto",
      `El propietario encarga a la agencia la comercialización del inmueble descrito en el expositivo, autorizándola a promocionarlo, publicitarlo, mostrar la vivienda y presentar ofertas, sin que la agencia quede facultada para firmar contratos en nombre del propietario ni para percibir cantidades del comprador salvo pacto escrito.`,
    ),
    clause(
      "Segunda",
      "Precio y condiciones de la venta",
      `El precio de salida se fija en <strong>${euros(
        amount(v.precio_salida),
      )}</strong>. Margen de negociación autorizado: ${textOr(
        v.precio_negociable,
        "sin margen",
      ).toLowerCase()}. Cualquier oferta que se aparte de estas condiciones se trasladará al propietario para su aceptación expresa y escrita.`,
    ),
    clause(
      "Tercera",
      "Honorarios",
      `Los honorarios de la agencia se fijan en <strong>${comision}</strong> sobre el precio de venta efectivo, más IVA, con un mínimo de ${euros(
        amount(v.comision_minimo),
      )} cuando se haya pactado. Los honorarios serán abonados por <strong>${textOr(
        v.pagador_comision,
        "el vendedor",
      ).toLowerCase()}</strong> y se devengarán en el momento del otorgamiento de la escritura pública o del contrato privado de compraventa con arras.`,
    ),
    clause(
      "Cuarta",
      "Régimen de exclusiva",
      `El encargo se otorga en régimen de <strong>${textOr(
        v.exclusiva,
        "no exclusiva",
      ).toLowerCase()}</strong>, por un plazo de <strong>${textOr(v.plazo_meses, "6")} meses</strong> desde la firma. ${textOr(
        v.renovacion,
        "No se prorroga automáticamente",
      )}. En régimen de exclusiva la agencia se obliga a una actividad comercial efectiva y a informar mensualmente del resultado de la comercialización.`,
    ),
    clause(
      "Quinta",
      "Obligaciones de la agencia",
      `La agencia se obliga a: (i) publicar anuncios veraces con el precio y las características reales del inmueble; (ii) no cobrar al comprador cantidades sin autorización escrita; (iii) custodiar las llaves con protocolo de entrega y devolución; (iv) mantener la confidencialidad de los datos del propietario; (v) informar de todas las ofertas recibidas; y (vi) cumplir la normativa autonómica de agentes inmobiliarios y de información al consumidor. Gastos de publicidad y fotografía: ${textOr(
        v.gastos_marketing,
        "a cargo de la agencia",
      ).toLowerCase()}.`,
    ),
    clause(
      "Sexta",
      "Obligaciones del propietario",
      `El propietario se obliga a: (i) acreditar su titularidad y ostentar facultades suficientes; (ii) aportar la documentación indicada en el expositivo en un plazo máximo de diez días; (iii) mantener el inmueble en condiciones de visita; (iv) comunicar las ofertas recibidas por otras vías durante la vigencia del encargo; y (v) no revocar el encargo en exclusiva durante su plazo sin abonar los honorarios pactados cuando exista comprador presentado por la agencia. Régimen de visitas: ${textOr(
        v.visitas,
        "con cita previa",
      ).toLowerCase()}.`,
    ),
    clause(
      "Séptima",
      "Protección de datos y publicidad",
      `Las partes tratan los datos personales conforme al Reglamento (UE) 2016/679 y a la Ley Orgánica 3/2018. ${textOr(
        v.proteccion_datos,
        "Se autoriza la publicación de datos del inmueble, no personales",
      )}. La agencia no publicará el nombre, teléfono ni dirección exacta del propietario sin su consentimiento expreso, y atenderá los derechos de acceso, rectificación, supresión y oposición en la dirección indicada en el encabezamiento.`,
    ),
    clause(
      "Octava",
      "Duración, desistimiento y jurisdicción",
      `El encargo finaliza por cumplimiento, por transcurso del plazo o por desistimiento escrito de cualquiera de las partes con quince días de preaviso, sin perjuicio de los honorarios devengados. Las partes se someten a los Juzgados y Tribunales del domicilio del propietario.`,
    ),
  ].join("");
}

function rgpdAnnex(v: Record<string, string>, tenant: TenantRow): string {
  return `
  <section class="annex">
    <h3>Anexo I · Información sobre protección de datos (RGPD)</h3>
    <p><strong>Responsable del tratamiento:</strong> ${
      tenant.legal_name || tenant.name
    }, con CIF ${tenant.cif || "___________"} y domicilio en ${
      tenant.address || "________________________"
    }. Correo de contacto: ${tenant.email || "___________"}.</p>
    <p><strong>Finalidad:</strong> gestión del presente contrato, comunicación entre las partes, cumplimiento de obligaciones legales (fiscales, registrales y de depósito de fianza) y, en su caso, reclamación de cantidades.</p>
    <p><strong>Base jurídica:</strong> ejecución del contrato (art. 6.1.b RGPD) y cumplimiento de obligaciones legales (art. 6.1.c RGPD).</p>
    <p><strong>Conservación:</strong> durante la vigencia del contrato y los plazos legales de prescripción (6 años a efectos mercantiles y fiscales; 5 años para acciones personales).</p>
    <p><strong>Destinatarios:</strong> administraciones públicas competentes, entidades bancarias para el cobro, notaría y registro cuando proceda, y proveedores tecnológicos que actúan como encargados del tratamiento con las garantías del art. 28 RGPD.</p>
    <p><strong>Derechos:</strong> acceso, rectificación, supresión, oposición, limitación y portabilidad, escribiendo a ${
      tenant.email || "___________"
    }, así como reclamación ante la Agencia Española de Protección de Datos (www.aepd.es).</p>
    <p>El arrendatario/comprador/propietario autoriza el envío de comunicaciones relacionadas con el contrato por medios electrónicos y la firma electrónica del mismo.</p>
  </section>`;
}

/** Timestamp line of a signature, in the language of the document. */
function timestampLine(stamp: EvidenceTimestamp | null, lang: DocLang): string {
  if (!stamp?.valid) return "";
  const time = stamp.time ? new Date(stamp.time).toLocaleString(DOC_LOCALE[lang]) : "—";
  const policy = lang === "en" ? "policy" : "política";
  return `<br/>${TERMS[lang].timestamp}: ${esc(stamp.tsa ?? "—")} · ${time} · ${policy} ${esc(
    stamp.policy || "—",
  )}`;
}

function signatureBlock(
  role: string,
  name: string | undefined,
  nif: string | undefined,
  signatures: SignatureRow[],
): string {
  const signature = signatures.find((sig) => sig.signer_name && name && sig.signer_name === name);
  const stamp = signature ? timestampLine(evidenceTimestamp(signature.evidence), "es") : "";
  const evidence = signature
    ? `<p class="sig-evidence">Firmado electrónicamente · ${esc(signature.provider)}${
        signature.completed_at ? ` · ${new Date(signature.completed_at).toLocaleString("es-ES")}` : ""
      }<br/>Huella SHA-256 del documento: <code>${esc(signature.doc_hash.slice(0, 32))}…</code><br/>Hash encadenado: <code>${
        signature.hash ? esc(signature.hash.slice(0, 32)) : "—"
      }…</code>${stamp}</p>`
    : `<p class="sig-evidence muted">Pendiente de firma</p>`;
  return `
    <div class="signature">
      <p class="sig-role">${esc(role)}</p>
      <p class="sig-name">${esc(name || "____________________________")}</p>
      <p class="sig-nif">NIF/NIE ${esc(nif || "____________")}</p>
      <div class="sig-line"></div>
      <p class="sig-caption">Firma</p>
      ${evidence}
    </div>`;
}

function partiesBlockIntl(
  values: Record<string, string>,
  rows: Array<[string, string[]]>,
  lang: Exclude<DocLang, "es">,
): string {
  const copy = PARTY_COPY[lang];
  return rows
    .map(([label, fields]) => {
      const [nameKey, nifKey, domicileKey, contactKey] = fields;
      const name = values[nameKey];
      const nif = values[nifKey];
      const domicile = values[domicileKey];
      const contact = values[contactKey] ?? "";
      const prefix = nameKey.split("_")[0];
      const marital = values[`${prefix}_estado_civil`];
      const phone = values[`${prefix}_telefono`];
      return `
        <div class="party">
          <p class="party-role">${esc(roleLabel(lang, label))}</p>
          <p><strong>${esc(name || "________________")}</strong>, ${copy.nif} ${esc(nif || "____________")},
          ${marital ? `${esc(marital)}, ` : ""}
          ${copy.address} ${esc(domicile || "________________________________")}${
            phone ? `${copy.phone} ${esc(phone)}` : ""
          }${contact ? `${copy.email} ${esc(contact)}` : ""}.</p>
        </div>`;
    })
    .join("");
}

function signatureBlockIntl(
  role: string,
  name: string | undefined,
  nif: string | undefined,
  signatures: SignatureRow[],
  lang: Exclude<DocLang, "es">,
): string {
  const signature = signatures.find((sig) => sig.signer_name && name && sig.signer_name === name);
  const locale = DOC_LOCALE[lang];
  const stamp = signature ? timestampLine(evidenceTimestamp(signature.evidence), lang) : "";
  const copy = {
    signed: TERMS[lang].signed,
    fingerprint: TERMS[lang].fingerprintSha256,
    chain: lang === "ca" ? "Hash encadenat" : "Chained hash",
    pending: lang === "ca" ? "Pendent de signatura" : "Pending signature",
    role: roleLabel(lang, role),
    nif: TERMS[lang].nif,
    caption: TERMS[lang].signature,
  };
  const evidence = signature
    ? `<p class="sig-evidence">${copy.signed} · ${esc(signature.provider)}${
        signature.completed_at ? ` · ${new Date(signature.completed_at).toLocaleString(locale)}` : ""
      }<br/>${copy.fingerprint}: <code>${esc(signature.doc_hash.slice(0, 32))}…</code><br/>${copy.chain}: <code>${
        signature.hash ? esc(signature.hash.slice(0, 32)) : "—"
      }…</code>${stamp}</p>`
    : `<p class="sig-evidence muted">${copy.pending}</p>`;
  return `
    <div class="signature">
      <p class="sig-role">${esc(copy.role)}</p>
      <p class="sig-name">${esc(name || "____________________________")}</p>
      <p class="sig-nif">${copy.nif} ${esc(nif || "____________")}</p>
      <div class="sig-line"></div>
      <p class="sig-caption">${copy.caption}</p>
      ${evidence}
    </div>`;
}

function rgpdAnnexIntl(
  tenant: TenantRow,
  lang: Exclude<DocLang, "es">,
): string {
  const company = tenant.legal_name || tenant.name;
  const cif = tenant.cif || "___________";
  const address = tenant.address || "________________________";
  const email = tenant.email || "___________";
  if (lang === "ca") {
    return `
  <section class="annex">
    <h3>Annex I · Informació sobre protecció de dades (RGPD)</h3>
    <p><strong>Responsable del tractament:</strong> ${company}, amb CIF ${cif} i domicili a ${address}. Correu de contacte: ${email}.</p>
    <p><strong>Finalitat:</strong> gestió del present contracte, comunicació entre les parts, compliment d'obligacions legals (fiscals, registrals i de dipòsit de fiança) i, si escau, reclamació de quantitats.</p>
    <p><strong>Base jurídica:</strong> execució del contracte (art. 6.1.b RGPD) i compliment d'obligacions legals (art. 6.1.c RGPD).</p>
    <p><strong>Conservació:</strong> durant la vigència del contracte i els terminis legals de prescripció (6 anys a efectes mercantils i fiscals; 5 anys per a accions personals).</p>
    <p><strong>Destinataris:</strong> administracions públiques competents, entitats bancàries per al cobrament, notaria i registre quan escaigui, i proveïdors tecnològics que actuen com a encarregats del tractament amb les garanties de l'art. 28 RGPD.</p>
    <p><strong>Drets:</strong> accés, rectificació, supressió, oposició, limitació i portabilitat, escrivint a ${email}, així com reclamació davant l'Agència Espanyola de Protecció de Dades (www.aepd.es).</p>
    <p>L'arrendatari/comprador/propietari autoritza l'enviament de comunicacions relacionades amb el contracte per mitjans electrònics i la signatura electrònica d'aquest.</p>
  </section>`;
  }
  return `
  <section class="annex">
    <h3>Annex I · Data protection information (GDPR)</h3>
    <p><strong>Data controller:</strong> ${company}, with Spanish tax ID (CIF) ${cif} and address at ${address}. Contact email: ${email}.</p>
    <p><strong>Purpose:</strong> management of this agreement, communication between the parties, compliance with legal obligations (tax, registry and deposit of security deposits) and, where applicable, recovery of sums due.</p>
    <p><strong>Legal basis:</strong> performance of the agreement (art. 6.1.b GDPR) and compliance with legal obligations (art. 6.1.c GDPR).</p>
    <p><strong>Retention:</strong> for the term of the agreement and the legal limitation periods (6 years for commercial and tax purposes; 5 years for personal actions).</p>
    <p><strong>Recipients:</strong> competent public authorities, banks for collection, notary and land registry where applicable, and technology providers acting as data processors with the safeguards of art. 28 GDPR.</p>
    <p><strong>Rights:</strong> access, rectification, erasure, objection, restriction and portability, by writing to ${email}, and the right to complain to the Spanish Data Protection Agency (www.aepd.es).</p>
    <p>The tenant/purchaser/owner authorises communications relating to the agreement by electronic means and the electronic signature of the agreement.</p>
  </section>`;
}

const TERRITORY_COPY = {
  ca: {
    depositLine: (habitual: number, other: number) =>
      `Fiança legal: ${habitual} mensualitat(s) de renda en habitatge habitual i ${other} en ús diferent del d'habitatge.`,
    deposit: (organismo: string, plazo: string) =>
      `L'arrendador dipositarà la fiança davant de ${organismo} en el termini de ${plazo}.`,
    noDeposit:
      "No existeix obligació de dipositar la fiança davant d'un organisme autonòmic; queda en poder de l'arrendador.",
    cedulaRequired: (norma: string) =>
      `Cèdula d'habitabilitat exigible (${norma}); se'n fan constar el codi i la vigència.`,
    cedulaDocument: (documento: string) =>
      `L'habitabilitat s'acredita mitjançant ${documento}.`,
    notice: (owner: number, tenant: number) =>
      `Preavís de no renovació: ${owner} mesos per a l'arrendador i ${tenant} mesos per a l'arrendatari (art. 10 LAU).`,
    languages: (list: string) =>
      `Llengües oficials: castellà i ${list}. Les parts poden sol·licitar una còpia del contracte en la llengua oficial que triïn.`,
  },
  en: {
    depositLine: (habitual: number, other: number) =>
      `Legal deposit: ${habitual} month(s) of rent for a habitual dwelling and ${other} for use other than housing.`,
    deposit: (organismo: string, plazo: string) =>
      `The landlord shall lodge the deposit with ${organismo} within ${plazo}.`,
    noDeposit:
      "There is no obligation to lodge the deposit with a regional authority; it remains with the landlord.",
    cedulaRequired: (norma: string) =>
      `Habitation certificate required (${norma}); its code and validity are stated.`,
    cedulaDocument: (documento: string) =>
      `Habitable condition is evidenced by ${documento}.`,
    notice: (owner: number, tenant: number) =>
      `Notice of non-renewal: ${owner} months for the landlord and ${tenant} months for the tenant (art. 10 LAU).`,
    languages: (list: string) =>
      `Official languages: Spanish and ${list}. The parties may request a copy of the agreement in the official language of their choice.`,
  },
} as const;

function territoryClauseIntl(
  variante: NonNullable<ReturnType<typeof getVariante>>,
  lang: Exclude<DocLang, "es">,
): string {
  const copy = TERRITORY_COPY[lang];
  const name = comunidadLabel(variante.id, variante.nombre, lang);
  const fallback = (value: string | null | undefined, es: string, other: string) =>
    esc(localizePhrase(lang, value) || (lang === "ca" ? es : other));
  const deposit =
    variante.deposito.obligatorio && variante.deposito.organismo
      ? copy.deposit(
          esc(variante.deposito.organismo),
          fallback(variante.deposito.plazo, "la normativa aplicable", "the applicable period"),
        )
      : copy.noDeposit;
  const cedula = variante.cedula.exigible
    ? copy.cedulaRequired(
        fallback(variante.cedula.norma, "normativa autonòmica", "regional legislation"),
      )
    : copy.cedulaDocument(esc(localizePhrase(lang, variante.cedula.documento)));
  const cooficials = variante.idioma.cooficiales
    .map((item) => localizePhrase(lang, item) ?? item)
    .join(", ");
  return clause(
    SHELL[lang].territoryNumber,
    SHELL[lang].territoryTitle(name),
    [
      copy.depositLine(variante.fianza.mesesVivienda, variante.fianza.mesesUsoDistinto),
      deposit,
      cedula,
      copy.notice(variante.preaviso.arrendadorMeses, variante.preaviso.arrendatarioMeses),
      variante.idioma.cooficiales.length ? copy.languages(cooficials) : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

export function renderContractHtml(options: RenderOptions): string {
  const { type, values: v, tenant, contractId, createdAt, signatures, seal } = options;
  const lang = docLang(v);
  const L = SHELL[lang];
  const title = lang === "es" ? type.label : docTitle(type.id, lang);
  const body =
    lang === "ca"
      ? type.id === "arrendamiento_vivienda"
        ? viviendaClausesCa(v)
        : type.id === "arrendamiento_temporal"
          ? temporalClausesCa(v)
          : type.id === "arrendamiento_habitacion"
            ? habitacionClausesCa(v)
            : type.id === "arras"
              ? arrasClausesCa(v)
              : encargoClausesCa(v)
      : lang === "en"
        ? type.id === "arrendamiento_vivienda"
          ? viviendaClausesEn(v)
          : type.id === "arrendamiento_temporal"
            ? temporalClausesEn(v)
            : type.id === "arrendamiento_habitacion"
              ? habitacionClausesEn(v)
              : type.id === "arras"
                ? arrasClausesEn(v)
                : encargoClausesEn(v)
        : type.id === "arrendamiento_vivienda"
          ? viviendaClauses(v)
          : type.id === "arrendamiento_temporal"
            ? temporalClauses(v)
            : type.id === "arrendamiento_habitacion"
              ? habitacionClauses(v)
              : type.id === "arras"
                ? arrasClauses(v)
                : encargoClauses(v);

  const extra = v.clausulas_adicionales
    ? clause(L.additionalNumber, L.additionalTitle, esc(v.clausulas_adicionales).replace(/\n/g, "<br/>"))
    : "";

  const propertyClause =
    type.id === "arrendamiento_habitacion"
      ? clause(
          L.expositiva,
          L.roomProperty,
          lang === "ca" ? roomDescriptionCa(v) : lang === "en" ? roomDescriptionEn(v) : roomDescription(v),
        )
      : clause(
          L.expositiva,
          L.property,
          lang === "ca"
            ? propertyDescriptionCa(v)
            : lang === "en"
              ? propertyDescriptionEn(v)
              : propertyDescription(v),
        );

  // Territorial regime taken from lib/variantes: fianza, deposit, cédula,
  // preaviso and language rights of the chosen comunidad.
  const variante = getVariante(v.comunidad_autonoma);
  const territorioClause = !variante
    ? ""
    : lang !== "es"
      ? territoryClauseIntl(variante, lang)
      : clause(
          "Autonómica",
          `Régimen aplicable en ${variante.nombre}`,
          [
            `Fianza legal: ${variante.fianza.mesesVivienda} mensualidad(es) de renta en vivienda habitual y ${variante.fianza.mesesUsoDistinto} en uso distinto del de vivienda.`,
            variante.deposito.obligatorio && variante.deposito.organismo
              ? `El arrendador depositará la fianza ante ${esc(variante.deposito.organismo)} en el plazo de ${esc(
                  variante.deposito.plazo ?? "la normativa aplicable",
                )}.`
              : "No existe obligación de depositar la fianza ante un organismo autonómico; queda en poder del arrendador.",
            variante.cedula.exigible
              ? `Cédula de habitabilidad exigible (${esc(variante.cedula.norma ?? "normativa autonómica")}); se hace constar su código y vigencia.`
              : `La habitabilidad se acredita mediante ${esc(variante.cedula.documento)}.`,
            `Preaviso de no renovación: ${variante.preaviso.arrendadorMeses} meses para el arrendador y ${variante.preaviso.arrendatarioMeses} meses para el arrendatario (art. 10 LAU).`,
            variante.idioma.cooficiales.length
              ? `Lenguas oficiales: castellano y ${variante.idioma.cooficiales.join(", ")}. Las partes pueden solicitar copia del contrato en la lengua oficial que elijan.`
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        );

  const partiesFor = (rows: Array<[string, string[]]>) =>
    lang === "es" ? partiesBlock(v, rows) : partiesBlockIntl(v, rows, lang);

  const parties =
    type.id === "arrendamiento_vivienda"
      ? partiesFor([
          ["Arrendador/a", ["arrendador_nombre", "arrendador_nif", "arrendador_domicilio", "arrendador_email"]],
          ["Arrendatario/a", ["arrendatario_nombre", "arrendatario_nif", "arrendatario_domicilio", "arrendatario_email"]],
          ...(v.arrendatario_num === "2"
            ? [["Segundo arrendatario/a", ["arrendatario2_nombre", "arrendatario2_nif", "", ""]] as [string, string[]]]
            : []),
        ])
      : type.id === "arrendamiento_temporal" || type.id === "arrendamiento_habitacion"
        ? partiesFor([
            ["Arrendador/a", ["arrendador_nombre", "arrendador_nif", "arrendador_domicilio", "arrendador_email"]],
            ["Arrendatario/a", ["arrendatario_nombre", "arrendatario_nif", "arrendatario_domicilio", "arrendatario_email"]],
          ])
        : type.id === "arras"
          ? partiesFor([
              ["Vendedor/a", ["vendedor_nombre", "vendedor_nif", "vendedor_domicilio", "vendedor_email"]],
              ["Comprador/a", ["comprador_nombre", "comprador_nif", "comprador_domicilio", "comprador_email"]],
            ])
          : lang === "es"
            ? `<div class="party"><p class="party-role">Agencia</p><p><strong>${esc(
                v.agencia_nombre || "________________",
              )}</strong>, con CIF ${esc(v.agencia_cif || "____________")}, domicilio en ${esc(
                v.agencia_domicilio || "________________________",
              )}, teléfono ${esc(v.agencia_telefono || "____________")} y correo ${esc(
                v.agencia_email || "____________",
              )}; actúa en nombre propio como agencia inmobiliaria ${
                v.agencia_registro ? `registrada con el nº ${esc(v.agencia_registro)}` : ""
              }, representada en este encargo por ${esc(v.agente_nombre || "________________")}.</p></div>
            ${partiesFor([["Propietario/a", ["propietario_nombre", "propietario_nif", "propietario_domicilio", "propietario_email"]]])}`
            : `<div class="party"><p class="party-role">${lang === "ca" ? "Agència" : "Agency"}</p><p><strong>${esc(
                v.agencia_nombre || "________________",
              )}</strong>, ${lang === "ca" ? "amb CIF" : "with CIF"} ${esc(v.agencia_cif || "____________")}, ${
                lang === "ca" ? "domicili a" : "address at"
              } ${esc(v.agencia_domicilio || "________________________")}, ${
                lang === "ca" ? "telèfon" : "telephone"
              } ${esc(v.agencia_telefono || "____________")} ${
                lang === "ca" ? "i correu" : "and email"
              } ${esc(v.agencia_email || "____________")}; ${
                lang === "ca"
                  ? `actua en nom propi com a agència immobiliària ${v.agencia_registro ? `registrada amb el núm. ${esc(v.agencia_registro)}` : ""}, representada en aquest encàrrec per ${esc(v.agente_nombre || "________________")}`
                  : `acts in its own name as a real estate agency ${v.agencia_registro ? `registered under no. ${esc(v.agencia_registro)}` : ""}, represented in this mandate by ${esc(v.agente_nombre || "________________")}`
              }.</p></div>
              ${partiesFor([["Propietario/a", ["propietario_nombre", "propietario_nif", "propietario_domicilio", "propietario_email"]]])}`;

  const sigBlock = (role: string, name: string | undefined, nif: string | undefined) =>
    lang === "es"
      ? signatureBlock(role, name, nif, signatures)
      : signatureBlockIntl(role, name, nif, signatures, lang);

  // Optional guarantor and witness: they sign after the parties.
  const extraSignatureBlocks = [
    v.avalista_nombre ? sigBlock("El avalista", v.avalista_nombre, v.avalista_nif) : "",
    v.testigo_nombre ? sigBlock("El testigo/a", v.testigo_nombre, v.testigo_nif) : "",
  ].join("");

  const signaturesHtml = (
    type.id === "encargo_venta"
      ? `${sigBlock("Por la agencia", v.agente_nombre || v.agencia_nombre, v.agencia_cif)}
         ${sigBlock("El propietario/a", v.propietario_nombre, v.propietario_nif)}`
      : type.id === "arras"
        ? `${sigBlock("El vendedor/a", v.vendedor_nombre, v.vendedor_nif)}
           ${sigBlock("El comprador/a", v.comprador_nombre, v.comprador_nif)}`
        : `${sigBlock("El arrendador/a", v.arrendador_nombre, v.arrendador_nif)}
           ${sigBlock("El arrendatario/a", v.arrendatario_nombre, v.arrendatario_nif)}
           ${v.arrendatario_num === "2" ? sigBlock("El segundo arrendatario/a", v.arrendatario2_nombre, v.arrendatario2_nif) : ""}`
  ) + extraSignatureBlocks;

  return `<article class="doc" id="contract-document">
  <header class="doc-head">
    <div>
      <p class="doc-brand">${esc(tenant.logo_text || tenant.name)}</p>
      <p class="doc-brand-meta">${esc(tenant.legal_name || tenant.name)}${
        tenant.cif ? ` · CIF ${esc(tenant.cif)}` : ""
      }${tenant.address ? `<br/>${esc(tenant.address)}` : ""}${
        tenant.email ? `<br/>${esc(tenant.email)}` : ""
      }${tenant.phone ? ` · ${esc(tenant.phone)}` : ""}</p>
    </div>
    <div class="doc-meta">
      <p class="doc-kind">${esc(title)}</p>
      <p>${L.reference} <strong>${esc(contractId.slice(0, 8).toUpperCase())}</strong></p>
      <p>${L.generated} ${new Date(createdAt).toLocaleDateString(DOC_LOCALE[lang])}</p>
      <p>${L.place} ${esc(v.inmueble_municipio || "____________")}</p>${lang !== "es" ? `
      <p>${TERMS[lang].language} ${lang === "ca" ? "Català" : "English"}</p>` : ""}
    </div>
  </header>

  <h2>${esc(title)}</h2>

  <section class="doc-parties">
    <h3>${L.reunited}</h3>
    <p>${L.intro(
      esc(v.inmueble_municipio || "____________"),
      lang === "es" ? longDate(createdAt.slice(0, 10)) : longDateFor(lang, createdAt.slice(0, 10)),
    )}</p>
    ${parties}
    <p class="doc-interviene">${L.intervene}</p>
  </section>

  <h2 class="doc-stipulations">${L.stipulations}</h2>
  ${propertyClause}
  ${territorioClause}
  ${body}
  ${extra}

  <section class="annex">
    <h3>${L.annexLegal}</h3>
    <ul>
      ${type.legalBasis.map((item) => `<li>${esc(item)}</li>`).join("")}
    </ul>
    <p class="muted">${L.legalNote}</p>
  </section>

  ${lang === "es" ? rgpdAnnex(v, tenant) : rgpdAnnexIntl(tenant, lang)}

  <section class="doc-signatures">
    <h3>${L.signatures}</h3>
    <p>${L.signatureIntro}</p>
    <div class="signature-grid">${signaturesHtml}</div>
  </section>

  ${
    seal
      ? `<section class="annex seal-block">
    <h3>${L.sealTitle}</h3>
    ${L.sealBody(seal.code, seal.url, seal.kid ?? "bricksign")}
  </section>`
      : ""
  }

  <footer class="doc-foot">
    <p>${L.footerGenerated(tenant.name, contractId)}</p>
    <p class="muted">${L.footerHash}</p>
  </footer>
</article>`;
}

export function documentSignatureNames(v: Record<string, string>, typeId: string): Array<{ role: string; name: string; email: string; nif: string }> {
  if (typeId === "encargo_venta") {
    return [
      { role: "agencia", name: v.agente_nombre || v.agencia_nombre || "Agencia", email: v.agencia_email || "", nif: v.agencia_cif || "" },
      { role: "propietario", name: v.propietario_nombre || "", email: v.propietario_email || "", nif: v.propietario_nif || "" },
    ];
  }
  if (typeId === "arras") {
    return [
      { role: "vendedor", name: v.vendedor_nombre || "", email: v.vendedor_email || "", nif: v.vendedor_nif || "" },
      { role: "comprador", name: v.comprador_nombre || "", email: v.comprador_email || "", nif: v.comprador_nif || "" },
    ];
  }
  const list = [
    { role: "arrendador", name: v.arrendador_nombre || "", email: v.arrendador_email || "", nif: v.arrendador_nif || "" },
    { role: "arrendatario", name: v.arrendatario_nombre || "", email: v.arrendatario_email || "", nif: v.arrendatario_nif || "" },
  ];
  if (v.arrendatario_num === "2" && v.arrendatario2_nombre) {
    list.push({ role: "arrendatario2", name: v.arrendatario2_nombre, email: v.arrendatario_email || "", nif: v.arrendatario2_nif || "" });
  }
  return list;
}

export { esc, optional };

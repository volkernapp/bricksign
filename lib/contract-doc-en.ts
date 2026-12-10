import { amount } from "./contracts";
import { clause, esc, longDateFor, moneyFor, textOr } from "./contract-doc-kit";
import { localizeChoice, withLocalizedChoices } from "./doc-values";

const d = (iso: string | undefined) => longDateFor("en", iso);
const eur = (value: string | undefined) => moneyFor("en", amount(value));

export function propertyDescriptionEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  const extras = [
    v.inmueble_superficie ? `${esc(v.inmueble_superficie)} m² built` : "",
    v.inmueble_habitaciones ? `${esc(v.inmueble_habitaciones)} bedrooms` : "",
    v.inmueble_banos ? `${esc(v.inmueble_banos)} bathrooms` : "",
    v.inmueble_amueblado ? esc(v.inmueble_amueblado).toLowerCase() : "",
    v.inmueble_certificado
      ? `energy performance certificate ${esc(v.inmueble_certificado)}`
      : "",
  ].filter(Boolean);

  return `<strong>${esc(v.inmueble_tipo || "Property")}</strong> located at ${esc(
    v.inmueble_direccion || "________________________________",
  )}, ${esc(v.inmueble_cp || "_____")} ${esc(v.inmueble_municipio || "__________")} (${
    v.inmueble_provincia ? esc(v.inmueble_provincia) : "__________"
  })${extras.length ? `, comprising ${extras.join(", ")}` : ""}.${
    v.inmueble_refcatastral
      ? ` Cadastral reference: <strong>${esc(v.inmueble_refcatastral)}</strong>.`
      : ""
  }${
    v.inmueble_registro
      ? ` Registered at the Land Registry: ${esc(v.inmueble_registro)}.`
      : ""
  }${
    v.inmueble_anexos ? ` The following annexes are included: ${esc(v.inmueble_anexos)}.` : ""
  }${
    v.inmueble_propiedad_horizontal === "Sí"
      ? " The property forms part of a building subject to the horizontal property regime, and Law 49/1960 of 21 July on Horizontal Property and the community rules apply, which the tenant/purchaser declares to know."
      : ""
  }`;
}

export function roomDescriptionEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  const shared = [
    v.zonas_compartidas ? `shared areas: ${esc(v.zonas_compartidas)}` : "",
    v.banos_compartidos ? `bathrooms: ${esc(v.banos_compartidos.toLowerCase())}` : "",
    v.vivienda_ocupantes ? `occupied by ${esc(v.vivienda_ocupantes)} people` : "",
    v.habitacion_amueblada ? esc(v.habitacion_amueblada).toLowerCase() : "",
    v.habitacion_superficie ? `${esc(v.habitacion_superficie)} m²` : "",
  ].filter(Boolean);

  return `<strong>One room</strong>${
    v.habitacion_identificacion ? ` (${esc(v.habitacion_identificacion)})` : ""
  } within a dwelling of type ${esc(v.inmueble_tipo || "").toLowerCase()} located at ${esc(
    v.inmueble_direccion || "________________________________",
  )}, ${esc(v.inmueble_cp || "_____")} ${esc(v.inmueble_municipio || "__________")} (${
    v.inmueble_provincia ? esc(v.inmueble_provincia) : "__________"
  })${shared.length ? `, with ${shared.join(", ")}` : ""}.${
    v.habitacion_equipamiento
      ? ` The room is delivered with the following equipment: ${esc(v.habitacion_equipamiento)}.`
      : ""
  }${
    v.inmueble_refcatastral
      ? ` Cadastral reference of the dwelling: <strong>${esc(v.inmueble_refcatastral)}</strong>.`
      : ""
  }${
    v.propietario_reside && v.propietario_reside.startsWith("Sí")
      ? " The landlord lives in the dwelling and shares the common areas with the tenant."
      : " The landlord does not live in the dwelling, which is used for room rentals."
  }`;
}

export function habitacionClausesEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  return [
    clause(
      "First",
      "Purpose",
      `The landlord lets to the tenant the use of the room described in the recitals, together with the right to use the common areas indicated, for <strong>${textOr(
        v.destino,
        "habitual residence",
      ).toLowerCase()}</strong>. The object of this agreement is only the room and the shared use of the common areas, not the whole dwelling. The room is delivered in good repair, clean and with the listed equipment, which the tenant declares to receive.`,
    ),
    clause(
      "Second",
      "Term and renewal",
      `The lease is agreed for <strong>${textOr(v.duracion_meses, "12")} months</strong> from ${d(
        v.fecha_inicio,
      )}, with the following continuation arrangement: <strong>${textOr(
        v.prorroga,
        "monthly renewal",
      ).toLowerCase()}</strong>. Either party may prevent renewal by giving ${textOr(
        v.preaviso,
        "30 days",
      )} written notice. At the end of the term the tenant shall return the room and keys in the same condition as received, save for ordinary wear and tear.`,
    ),
    clause(
      "Third",
      "Rent and indexation",
      `The monthly rent is <strong>${eur(v.renta_mensual)}</strong>, payable monthly in advance within the first ${textOr(
        v.renta_dia_pago,
        "five",
      )} days of each month by transfer to account <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>. The rent shall be updated in accordance with: <strong>${textOr(
        v.actualizacion,
        "the applicable reference index",
      )}</strong>, without exceeding the legal limits in force. Failure to pay one month's rent or equivalent sums entitles the landlord to terminate the agreement.`,
    ),
    clause(
      "Fourth",
      "Services, utilities and expenses",
      `Services and utilities are arranged as follows: <strong>${textOr(
        v.servicios_incluidos,
        "as agreed",
      ).toLowerCase()}</strong>. Community expenses shall be <strong>${textOr(
        v.gastos_comunidad,
        "borne by the landlord",
      ).toLowerCase()}</strong>. Cleaning: <strong>${textOr(v.limpieza, "not included").toLowerCase()}</strong>. The tenant is liable for extraordinary consumption caused by abnormal use and for the cost of any damage caused to the common areas.`,
    ),
    clause(
      "Fifth",
      "Deposit and guarantees",
      `The tenant delivers on this date <strong>${moneyFor(
        "en",
        amount(v.renta_mensual) * Number(v.fianza_meses || 1),
      )}</strong> as a deposit equal to ${textOr(
        v.fianza_meses,
        "1",
      )} month(s) of rent, to be lodged with the regional authority where required by law and returned at the end of the agreement after checking the condition of the room and payment of services.${
        v.garantia_adicional
          ? ` An additional guarantee of ${eur(v.garantia_adicional)} is also agreed for the same purpose.`
          : ""
      }`,
    ),
    clause(
      "Sixth",
      "Coexistence and common areas",
      `The parties undertake to respect the house rules${
        v.normas_convivencia
          ? `: <em>${esc(v.normas_convivencia).replace(/\n/g, "<br/>")}</em>`
          : " in force in the dwelling"
      }. The tenant shall use the common areas with respect for the other occupants, keep clean whatever he or she uses and not disturb the peace. Visits: <strong>${textOr(
        v.visitas,
        "by prior appointment",
      ).toLowerCase()}</strong>. The tenant may not change the use of the room or move into other rooms or areas that are not leased.`,
    ),
    clause(
      "Seventh",
      "Maintenance, works and liability",
      `The landlord is responsible for repairs necessary to keep the dwelling and the room habitable; the tenant is responsible for minor repairs due to ordinary use and for damage caused by the tenant or guests. No works altering the layout of the room or common areas shall be carried out without the landlord's written consent. The tenant shall allow access for repairs and maintenance visits with prior notice.`,
    ),
    clause(
      "Eighth",
      "Assignment, subletting and pets",
      `Assignment and subletting are <strong>${textOr(
        v.subarriendo,
        "prohibited",
      ).toLowerCase()}</strong>. Pets: <strong>${textOr(
        v.mascotas,
        "not permitted",
      ).toLowerCase()}</strong>. The tenant may not permanently accommodate persons other than those named in the agreement without written authorisation.`,
    ),
    clause(
      "Ninth",
      "Termination",
      `Grounds for termination include non-payment of rent or deposit, use other than that agreed, serious damage to the room or common areas, conduct that prevents coexistence and any other grounds provided by law. The terminating party shall give reliable written notice with the agreed notice period, and outstanding sums shall be settled.`,
    ),
    clause(
      "Tenth",
      "Governing law and jurisdiction",
      `This agreement is governed by Law 29/1994 of 24 November on Urban Leases and, supplementarily, by the Civil Code, without prejudice to mandatory rules and regional housing legislation. The parties submit to the courts of the place where the dwelling is located, waiving any other forum.`,
    ),
  ].join("");
}

export function viviendaClausesEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  const total = Number(v.duracion_meses || 12);
  return [
    clause(
      "First",
      "Purpose",
      `The landlord lets to the tenant the use of the dwelling described in the preceding stipulation, for <strong>${textOr(
        v.destino,
        "habitual and permanent residence",
      )}</strong>, excluding any other use. The dwelling is delivered in good repair and habitable condition, with the habitation certificate or equivalent licence where regional law requires it, and with the registered energy performance certificate.`,
    ),
    clause(
      "Second",
      "Term",
      `The lease is agreed for <strong>${total} months</strong> from ${d(
        v.fecha_inicio,
      )}. Where the landlord is an individual, the agreement shall be mandatorily extended in annual periods up to five years; where the landlord is a legal entity, up to seven years (arts. 9.1 and 9.2 LAU). The tenant may withdraw after six months by giving ${textOr(
        v.preaviso,
        "30 days",
      )} notice.`,
    ),
    clause(
      "Third",
      "Rent",
      `The monthly rent is <strong>${eur(v.renta_mensual)}</strong>, payable monthly in advance within the first ${textOr(
        v.renta_dia_pago,
        "five",
      )} days of each month by transfer to account <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>, and the issue of receipts is not a condition of payment. Late payment shall accrue statutory interest and, where agreed, default interest, without prejudice to the landlord's right to terminate (art. 27 LAU).`,
    ),
    clause(
      "Fourth",
      "Rent review",
      `The rent shall be reviewed annually in accordance with: <strong>${textOr(
        v.actualizacion,
        "the applicable reference index",
      )}</strong>. The review shall be notified in writing with the new amount and effective date, and may not exceed the legal limits in force, in particular those set by Law 12/2023 of 24 May on the right to housing and the sole additional provision of Royal Decree-Law 7/2019 where applicable.`,
    ),
    clause(
      "Fifth",
      "Deposit and guarantees",
      `The tenant delivers on this date the sum of <strong>${moneyFor(
        "en",
        amount(v.renta_mensual) * Number(v.fianza_meses || 1),
      )}</strong> as the legal deposit equal to ${textOr(
        v.fianza_meses,
        "1",
      )} month(s) of rent, to be lodged with the competent regional authority where required by law and returned at the end of the agreement within the legal period of one month (art. 36 LAU).${
        v.garantia_adicional
          ? ` An additional guarantee of ${eur(v.garantia_adicional)} is also agreed, subject to the legal limit of two months' rent.`
          : ""
      }`,
    ),
    clause(
      "Sixth",
      "Utilities and expenses",
      `Electricity, water, gas and refuse services shall be paid as follows: <strong>${textOr(
        v.suministros,
        "borne by the tenant",
      )}</strong>. Ordinary community expenses shall be <strong>${textOr(
        v.gastos_comunidad,
        "borne by the landlord",
      ).toLowerCase()}</strong> and the property tax and municipal charges, <strong>${textOr(
        v.ibi,
        "borne by the landlord",
      ).toLowerCase()}</strong>. Conservation works and repairs necessary to keep the dwelling habitable are borne by the landlord (art. 21 LAU); minor repairs due to ordinary use are borne by the tenant (art. 21.4 LAU).`,
    ),
    clause(
      "Seventh",
      "Occupation, works, assignment and pets",
      `The dwelling shall be occupied by ${textOr(
        v.convivientes,
        "the signatory parties",
      )}. Improvement works: <strong>${textOr(
        v.obras,
        "not permitted without written consent",
      ).toLowerCase()}</strong>. Assignment and subletting are <strong>${textOr(
        v.subarriendo,
        "prohibited",
      ).toLowerCase()}</strong>. Pets: <strong>${textOr(
        v.mascotas,
        "not permitted",
      ).toLowerCase()}</strong>. The tenant undertakes to respect the horizontal property rules, municipal by-laws and community house rules.`,
    ),
    clause(
      "Eighth",
      "Obligations of the parties",
      `The landlord delivers the dwelling with installations and services in working order and is liable for hidden defects. The tenant undertakes to use the dwelling for the agreed purpose, keep it in good condition, return it at the end of the agreement, allow conservation works and not carry out works altering the property without written consent. The tenant ${
        v.seguro_arrendatario === "Sí, obligatorio"
          ? "shall take out and maintain contents and public liability insurance and provide evidence to the landlord"
          : "may voluntarily take out contents and public liability insurance"
      }.`,
    ),
    clause(
      "Ninth",
      "Termination",
      `Grounds for termination are those in art. 35 LAU, in particular non-payment of rent or equivalent sums, breach of the agreed use and conduct contrary to coexistence, as well as the other grounds in art. 27 and applicable law. Termination shall be notified reliably and with the legally required notice.`,
    ),
    clause(
      "Tenth",
      "Jurisdiction and forum",
      `The parties submit to the courts of the place where the property is located, expressly waiving any other forum, and to Spanish law. Before resorting to court they may submit their disputes to mediation or consumer arbitration where appropriate.`,
    ),
  ].join("");
}

export function temporalClausesEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  return [
    clause(
      "First",
      "Purpose and reason for temporary use",
      `The landlord lets to the tenant the use of the dwelling identified in the recitals for a specific time and a specific use: <strong>${textOr(
        v.causa_temporal,
        "temporary use",
      )}</strong>. The parties expressly state the reason justifying the temporary nature: <em>${textOr(
        v.causa_detalle,
        "________________________________",
      )}</em>, which is the determining cause of the agreement and not a habitual residence. The tenant declares that he or she will not reside permanently in the dwelling and has another habitual residence.${
        v.uso_distinto ? ` Different use agreed: ${esc(v.uso_distinto)}.` : ""
      }`,
    ),
    clause(
      "Second",
      "Term",
      `The lease is agreed from ${d(v.fecha_inicio)} to ${d(
        v.fecha_fin,
      )}, and its duration may not exceed twelve months per season. The agreement shall terminate automatically on expiry, without mandatory extension or tacit renewal, unless expressly agreed in writing by the parties: <strong>${textOr(
        v.prorroga_temporal,
        "not renewable",
      ).toLowerCase()}</strong>.`,
    ),
    clause(
      "Third",
      "Rent and deposit",
      `The rent is <strong>${eur(v.renta_mensual)}</strong> payable <strong>${textOr(
        v.renta_periodo,
        "monthly",
      ).toLowerCase()}</strong> in advance to account <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>. A deposit of <strong>${textOr(
        v.fianza_meses,
        "1 month",
      )}</strong> of rent is delivered, securing performance of the obligations and returned once the condition of the dwelling and payment of utilities have been verified.`,
    ),
    clause(
      "Fourth",
      "Utilities, cleaning and maintenance",
      `Utilities: <strong>${textOr(v.suministros, "borne by the tenant").toLowerCase()}</strong>. Final cleaning: <strong>${textOr(
        v.limpieza,
        "borne by the tenant",
      ).toLowerCase()}</strong>. The tenant is liable for damage beyond ordinary wear and tear and shall return the keys and all access devices on the last day of the term.`,
    ),
    clause(
      "Fifth",
      "Nature and applicable law",
      `This agreement is governed by Law 29/1994 of 24 November on Urban Leases under its regime for leases for use other than housing (art. 3 LAU) and, supplementarily, by the Civil Code. The parties declare that they know this regime does not provide for mandatory extension in favour of the landlord or a preferential right of acquisition, and that the dwelling is not the tenant's habitual residence.`,
    ),
    clause(
      "Sixth",
      "Jurisdiction",
      `The parties submit to the courts of the place where the property is located.`,
    ),
  ].join("");
}

export function arrasClausesEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  const kindRaw = v.arras_tipo || "penitenciales";
  const kind = localizeChoice("en", kindRaw) ?? kindRaw;
  const consequence =
    v.incumplimiento === "Pérdida total de las arras"
      ? "the purchaser's breach shall cause the loss of the sum paid as earnest money, and the seller's breach shall require repayment of the same sum"
      : v.incumplimiento === "Indemnización de daños y perjuicios"
        ? "breach entitles the performing party to claim damages, crediting the sum paid"
        : "if the purchaser breaches, the sum paid is forfeited; if the seller breaches, it must be repaid double (art. 1454 of the Civil Code)";
  return [
    clause(
      "First",
      "Purpose of the agreement",
      `The seller undertakes to transfer to the purchaser full ownership of the property described in the recitals, free of charges other than those expressly listed, and the purchaser undertakes to acquire it on the terms agreed herein.`,
    ),
    clause(
      "Second",
      "Price",
      `The total purchase price is set at <strong>${eur(
        v.precio_total,
      )}</strong>, which the purchaser shall pay when the public deed is executed, after deducting the sum paid as earnest money.`,
    ),
    clause(
      "Third",
      "Sum paid",
      `On this date the purchaser pays the seller <strong>${eur(
        v.arras_importe,
      )}</strong> by ${textOr(
        v.forma_pago,
        "bank transfer",
      ).toLowerCase()}, from account ${textOr(v.cuenta_comprador, "________")} to account ${textOr(
        v.cuenta_vendedor,
        "________",
      )}, the transfer receipt serving as evidence. The parties classify this payment as <strong>earnest money (arras ${esc(
        kind.toLowerCase(),
      )})</strong>=${
        kindRaw === "Confirmatorias"
          ? " sums paid on account confirming the sale and deducted from the price, without a right to withdraw"
          : kindRaw === "Penitenciales"
            ? " sums allowing either party to withdraw from the agreement, with the consequences of art. 1454 of the Civil Code"
            : " sums securing performance and credited against the price as part of it"
      }.`,
    ),
    clause(
      "Fourth",
      "Deadline for the public deed",
      `The parties undertake to execute the public deed of sale by the final deadline of ${d(
        v.fecha_limite,
      )}, before the notary ${textOr(
        v.notaria,
        "of the municipality where the property is located",
      )}. The purchaser shall bear notary and registration costs and transfer tax or VAT/stamp duty as applicable; the seller shall bear municipal capital gains tax and the remaining costs attributable to the seller.`,
    ),
    clause(
      "Fifth",
      "Financing",
      v.financiacion && v.financiacion !== "No se pacta"
        ? `The agreement is subject to the suspensive condition that the purchaser obtains mortgage financing for <strong>${esc(
            localizeChoice("en", v.financiacion) ?? v.financiacion,
          )}</strong> of the price within ${textOr(
            v.plazo_financiacion,
            "30 calendar days",
          )}, under Law 5/2019 of 15 March on real estate credit agreements. If refusal of financing is documented within the deadline, the agreement shall have no effect and the earnest money shall be returned to the purchaser.`
        : "The purchaser waives the benefit of inventory and does not condition the sale on obtaining third-party financing, declaring that he or she has capacity to pay the full price.",
    ),
    clause(
      "Sixth",
      "Charges, condition and horizontal property",
      `The seller declares that the property is free of charges, leases and occupants other than those expressly listed in the recitals, and that community fees and bills are up to date, providing certification from the administrator. ${
        v.inmueble_propiedad_horizontal === "Sí"
          ? "The property is subject to the horizontal property regime (Law 49/1960 of 21 July) and the Land Registry extract and community rules shall be attached."
          : ""
      } The purchaser declares to know the condition of the property and accepts it as delivered.`,
    ),
    clause(
      "Seventh",
      "Breach",
      `In the event of breach of the deadline or of the obligations assumed, ${consequence}. The parties may also seek specific performance under art. 1504 of the Civil Code where applicable.`,
    ),
    clause(
      "Eighth",
      "Taxes and form",
      `The sale shall be documented in a public deed and registered at the Land Registry. The parties declare that the data and documents provided are true and that this agreement records their complete will, with no conditions other than those written here. The parties submit to the courts of the place where the property is located.`,
    ),
  ].join("");
}

export function encargoClausesEn(v: Record<string, string>): string {
  v = withLocalizedChoices("en", v);
  const commission = v.comision_pct ? `${esc(v.comision_pct)} %` : "3 %";
  return [
    clause(
      "First",
      "Mandate and purpose",
      `The owner entrusts the agency with the marketing of the property described in the recitals, authorising it to promote and advertise it, show the property and present offers, without the agency being entitled to sign agreements on the owner's behalf or collect sums from the purchaser save by written agreement.`,
    ),
    clause(
      "Second",
      "Asking price and sale conditions",
      `The asking price is set at <strong>${eur(
        v.precio_salida,
      )}</strong>. Authorised negotiating margin: ${textOr(
        v.precio_negociable,
        "none",
      ).toLowerCase()}. Any offer departing from these conditions shall be referred to the owner for express written acceptance.`,
    ),
    clause(
      "Third",
      "Fees",
      `The agency's fees are set at <strong>${commission}</strong> of the effective sale price, plus VAT, with a minimum of ${eur(
        v.comision_minimo,
      )} where agreed. Fees shall be paid by <strong>${textOr(
        v.pagador_comision,
        "the seller",
      ).toLowerCase()}</strong> and shall accrue when the public deed or the private sale agreement with earnest money is executed.`,
    ),
    clause(
      "Fourth",
      "Exclusivity",
      `The mandate is granted on a <strong>${textOr(
        v.exclusiva,
        "non-exclusive",
      ).toLowerCase()}</strong> basis for <strong>${textOr(v.plazo_meses, "6")} months</strong> from signature. ${textOr(
        v.renovacion,
        "It is not automatically renewed",
      )}. Under an exclusive mandate the agency undertakes to carry out effective commercial activity and report monthly on marketing results.`,
    ),
    clause(
      "Fifth",
      "Agency obligations",
      `The agency undertakes to: (i) publish truthful advertisements with the real price and features of the property; (ii) not charge the purchaser without written authorisation; (iii) keep keys under a delivery and return protocol; (iv) keep the owner's data confidential; (v) report all offers received; and (vi) comply with regional real estate agent and consumer information rules. Advertising and photography costs: ${textOr(
        v.gastos_marketing,
        "borne by the agency",
      ).toLowerCase()}.`,
    ),
    clause(
      "Sixth",
      "Owner obligations",
      `The owner undertakes to: (i) prove ownership and sufficient powers; (ii) provide the documents listed in the recitals within ten days; (iii) keep the property in a condition suitable for viewings; (iv) report offers received through other channels during the mandate; and (v) not revoke an exclusive mandate during its term without paying the agreed fees where a purchaser introduced by the agency exists. Viewing arrangements: ${textOr(
        v.visitas,
        "by prior appointment",
      ).toLowerCase()}.`,
    ),
    clause(
      "Seventh",
      "Data protection and advertising",
      `The parties process personal data in accordance with Regulation (EU) 2016/679 and Organic Law 3/2018. ${textOr(
        v.proteccion_datos,
        "Publication of property data, not personal data, is authorised",
      )}. The agency shall not publish the owner's name, telephone number or exact address without express consent, and shall handle access, rectification, erasure and objection rights at the address stated in the heading.`,
    ),
    clause(
      "Eighth",
      "Term, withdrawal and jurisdiction",
      `The mandate ends on performance, expiry of the term or written withdrawal by either party on fifteen days' notice, without prejudice to fees accrued. The parties submit to the courts of the owner's domicile.`,
    ),
  ].join("");
}

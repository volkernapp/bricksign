import { amount } from "./contracts";
import { clause, esc, longDateFor, moneyFor, textOr } from "./contract-doc-kit";
import { localizeChoice, withLocalizedChoices } from "./doc-values";

const d = (iso: string | undefined) => longDateFor("ca", iso);
const eur = (value: string | undefined) => moneyFor("ca", amount(value));

export function propertyDescriptionCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  const extres = [
    v.inmueble_superficie ? `${esc(v.inmueble_superficie)} m² construïts` : "",
    v.inmueble_habitaciones ? `${esc(v.inmueble_habitaciones)} habitacions` : "",
    v.inmueble_banos ? `${esc(v.inmueble_banos)} banys` : "",
    v.inmueble_amueblado ? esc(v.inmueble_amueblado).toLowerCase() : "",
    v.inmueble_certificado
      ? `certificat d'eficiència energètica ${esc(v.inmueble_certificado)}`
      : "",
  ].filter(Boolean);

  return `<strong>${esc(v.inmueble_tipo || "Immoble")}</strong> situat a ${esc(
    v.inmueble_direccion || "________________________________",
  )}, ${esc(v.inmueble_cp || "_____")} ${esc(v.inmueble_municipio || "__________")} (${
    v.inmueble_provincia ? esc(v.inmueble_provincia) : "__________"
  })${extres.length ? `, de ${extres.join(", ")}` : ""}.${
    v.inmueble_refcatastral
      ? ` Referència catastral: <strong>${esc(v.inmueble_refcatastral)}</strong>.`
      : ""
  }${
    v.inmueble_registro
      ? ` Inscrit al Registre de la Propietat: ${esc(v.inmueble_registro)}.`
      : ""
  }${
    v.inmueble_anexos ? ` S'inclouen com a annexos: ${esc(v.inmueble_anexos)}.` : ""
  }${
    v.inmueble_propiedad_horizontal === "Sí"
      ? " L'immoble forma part d'un edifici subjecte al règim de propietat horitzontal, i hi són aplicables la Llei 49/1960, de 21 de juliol, de propietat horitzontal, i els estatuts de la comunitat, que l'arrendatari/adquirent declara conèixer."
      : ""
  }`;
}

export function roomDescriptionCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  const compartit = [
    v.zonas_compartidas ? `zones comunes: ${esc(v.zonas_compartidas)}` : "",
    v.banos_compartidos ? `banys: ${esc(v.banos_compartidos.toLowerCase())}` : "",
    v.vivienda_ocupantes ? `ocupada per ${esc(v.vivienda_ocupantes)} persones` : "",
    v.habitacion_amueblada ? esc(v.habitacion_amueblada).toLowerCase() : "",
    v.habitacion_superficie ? `${esc(v.habitacion_superficie)} m²` : "",
  ].filter(Boolean);

  return `<strong>Una habitació</strong>${
    v.habitacion_identificacion ? ` (${esc(v.habitacion_identificacion)})` : ""
  } integrada en un habitatge ${esc(v.inmueble_tipo || "").toLowerCase()} situat a ${esc(
    v.inmueble_direccion || "________________________________",
  )}, ${esc(v.inmueble_cp || "_____")} ${esc(v.inmueble_municipio || "__________")} (${
    v.inmueble_provincia ? esc(v.inmueble_provincia) : "__________"
  })${compartit.length ? `, de ${compartit.join(", ")}` : ""}.${
    v.habitacion_equipamiento
      ? ` L'habitació es lliura amb el següent equipament: ${esc(v.habitacion_equipamiento)}.`
      : ""
  }${
    v.inmueble_refcatastral
      ? ` Referència catastral de l'habitatge: <strong>${esc(v.inmueble_refcatastral)}</strong>.`
      : ""
  }${
    v.propietario_reside && v.propietario_reside.startsWith("Sí")
      ? " L'arrendador resideix a l'habitatge i comparteix amb l'arrendatari les zones comunes."
      : " L'arrendador no resideix a l'habitatge, que es dedica a l'arrendament per habitacions."
  }`;
}

export function habitacionClausesCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  return [
    clause(
      "Primera",
      "Objecte",
      `L'arrendador cedeix a l'arrendatari l'ús de l'habitació descrita a l'expositiu, juntament amb el dret d'ús de les zones comunes indicades, per a <strong>${textOr(
        v.destino,
        "habitatge habitual",
      ).toLowerCase()}</strong>. L'objecte del contracte és únicament l'habitació i l'ús compartit de les zones comunes, no la totalitat de l'habitatge. L'habitació es lliura en bon estat de conservació, neta i amb l'equipament inventariat, que l'arrendatari declara rebre.`,
    ),
    clause(
      "Segona",
      "Durada i pròrroga",
      `L'arrendament es pacta per <strong>${textOr(v.duracion_meses, "12")} mesos</strong> des del ${d(
        v.fecha_inicio,
      )}, amb la previsió de continuació següent: <strong>${textOr(
        v.prorroga,
        "pròrroga mensual",
      ).toLowerCase()}</strong>. Per no renovar-lo, qualsevol de les parts ho comunicarà per escrit amb un preavís de ${textOr(
        v.preaviso,
        "30 dies",
      )}. En finalitzar, l'arrendatari tornarà l'habitació i les claus en el mateix estat en què les va rebre, llevat del deteriorament per ús ordinari.`,
    ),
    clause(
      "Tercera",
      "Renda i actualització",
      `La renda mensual és de <strong>${eur(v.renta_mensual)}</strong>, pagadera per mensualitats anticipades dins dels ${textOr(
        v.renta_dia_pago,
        "primers cinc",
      )} dies de cada mes mitjançant transferència al compte <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>. La renda s'actualitzarà d'acord amb: <strong>${textOr(
        v.actualizacion,
        "l'índex de referència aplicable",
      )}</strong>, sense superar els límits legals vigents. L'impagament d'una mensualitat o de les quantitats assimilades faculta l'arrendador per resoldre el contracte.`,
    ),
    clause(
      "Quarta",
      "Serveis, subministraments i despeses",
      `Els serveis i subministraments s'ajusten al següent: <strong>${textOr(
        v.servicios_incluidos,
        "segons el pactat",
      ).toLowerCase()}</strong>. Les despeses de comunitat seran <strong>${textOr(
        v.gastos_comunidad,
        "a càrrec de l'arrendador",
      ).toLowerCase()}</strong>. Neteja: <strong>${textOr(v.limpieza, "no inclosa").toLowerCase()}</strong>. L'arrendatari respon del consum extraordinari derivat d'un ús anormal i del cost dels desperfectes que causi a les zones comunes.`,
    ),
    clause(
      "Cinquena",
      "Fiança i garanties",
      `L'arrendatari lliura en aquest acte <strong>${moneyFor(
        "ca",
        amount(v.renta_mensual) * Number(v.fianza_meses || 1),
      )}</strong> com a fiança equivalent a ${textOr(
        v.fianza_meses,
        "1",
      )} mensualitat(s) de renda, que es dipositarà a l'organisme autonòmic quan la normativa ho exigeixi i es restituirà en finalitzar el contracte després de comprovar l'estat de l'habitació i el pagament dels serveis.${
        v.garantia_adicional
          ? ` Es pacta a més una garantia addicional de ${eur(v.garantia_adicional)}, amb la mateixa finalitat.`
          : ""
      }`,
    ),
    clause(
      "Sisena",
      "Convivència i zones comunes",
      `Les parts es comprometen a respectar les normes de convivència${
        v.normas_convivencia
          ? `: <em>${esc(v.normas_convivencia).replace(/\n/g, "<br/>")}</em>`
          : " vigents a l'habitatge"
      }. L'arrendatari farà servir les zones comunes respectant els altres ocupants, mantindrà net el que faci servir i no pertorbarà el descans. Visites: <strong>${textOr(
        v.visitas,
        "amb cita prèvia",
      ).toLowerCase()}</strong>. L'arrendatari no podrà canviar l'ús de l'habitació ni instal·lar-se en altres habitacions o estances no arrendades.`,
    ),
    clause(
      "Setena",
      "Conservació, obres i responsabilitat",
      `L'arrendador respon de les reparacions necessàries per mantenir l'habitatge i l'habitació en condicions d'habitabilitat; l'arrendatari, de les petites reparacions per ús ordinari i dels danys causats per ell o pels seus convidats. No es faran obres que modifiquin la configuració de l'habitació o de les zones comunes sense consentiment escrit de l'arrendador. L'arrendatari permetrà l'accés per a reparacions i visites de manteniment amb avís previ.`,
    ),
    clause(
      "Vuitena",
      "Cessió, subarrendament i mascotes",
      `La cessió i el subarrendament queden <strong>${textOr(
        v.subarriendo,
        "prohibits",
      ).toLowerCase()}</strong>. Les mascotes: <strong>${textOr(
        v.mascotas,
        "no permeses",
      ).toLowerCase()}</strong>. L'arrendatari no podrà allotjar de manera permanent persones diferents de les que consten al contracte sense autorització escrita.`,
    ),
    clause(
      "Novena",
      "Resolució i extinció",
      `Són causes de resolució la falta de pagament de la renda o de la fiança, l'ús diferent del pactat, els danys greus a l'habitació o a les zones comunes, les conductes que impedeixin la convivència i les altres previstes per la llei. La part que resolgui ho comunicarà per escrit de manera fefaent, amb l'antelació pactada, i es liquidaran les quantitats degudes.`,
    ),
    clause(
      "Desena",
      "Legislació aplicable i jurisdicció",
      `Aquest contracte es regeix per la Llei 29/1994, de 24 de novembre, d'arrendaments urbans, i supletòriament pel Codi civil, sense perjudici de les normes imperatives aplicables i de la normativa autonòmica d'habitatge. Les parts se sotmeten als jutjats i tribunals del lloc de l'habitatge, amb renúncia a qualsevol altre fur.`,
    ),
  ].join("");
}

export function viviendaClausesCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  const total = Number(v.duracion_meses || 12);
  return [
    clause(
      "Primera",
      "Objecte",
      `L'arrendador cedeix a l'arrendatari l'ús de l'habitatge descrit a l'estipulació anterior, destinat a <strong>${textOr(
        v.destino,
        "habitatge habitual i permanent",
      )}</strong>, amb exclusió de qualsevol altre ús. L'habitatge es lliura en bon estat de conservació i habitabilitat, amb la cèdula d'habitabilitat o llicència equivalent quan la normativa autonòmica ho exigeixi, i amb el certificat d'eficiència energètica registrat.`,
    ),
    clause(
      "Segona",
      "Durada",
      `L'arrendament es pacta per un termini de <strong>${total} mesos</strong>, comptats des del ${d(
        v.fecha_inicio,
      )}. Si l'arrendador és persona física, el contracte es prorrogarà obligatòriament per terminis anuals fins a arribar a cinc anys; si és persona jurídica, fins a set anys (art. 9.1 i 9.2 LAU). L'arrendatari podrà desistir del contracte un cop transcorreguts sis mesos, comunicant-ho amb ${textOr(
        v.preaviso,
        "30 dies",
      )} d'antelació.`,
    ),
    clause(
      "Tercera",
      "Renda",
      `La renda mensual és de <strong>${eur(v.renta_mensual)}</strong>, pagadera per mensualitats anticipades, dins dels ${textOr(
        v.renta_dia_pago,
        "primers cinc",
      )} dies de cada mes, mitjançant transferència al compte <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>, sense que el lliurament de rebuts sigui requisit per al pagament. El retard en el pagament meritarà l'interès legal i, si escau, l'interès de demora pactat, sense perjudici de la facultat resolutòria de l'arrendador (art. 27 LAU).`,
    ),
    clause(
      "Quarta",
      "Actualització de la renda",
      `La renda s'actualitzarà anualment d'acord amb: <strong>${textOr(
        v.actualizacion,
        "l'índex de referència aplicable",
      )}</strong>. La revisió es notificarà per escrit amb el nou import i la data d'efecte, sense que pugui superar els límits legals vigents, en particular els establerts per la Llei 12/2023, de 24 de maig, pel dret a l'habitatge, i la disposició addicional única del Reial decret llei 7/2019 en els supòsits en què sigui aplicable.`,
    ),
    clause(
      "Cinquena",
      "Fiança i garanties",
      `L'arrendatari lliura en aquest acte la quantitat de <strong>${moneyFor(
        "ca",
        amount(v.renta_mensual) * Number(v.fianza_meses || 1),
      )}</strong> com a fiança legal equivalent a ${textOr(
        v.fianza_meses,
        "1",
      )} mensualitat(s) de renda, que es dipositarà a l'organisme autonòmic corresponent quan la normativa ho exigeixi i es restituirà en finalitzar el contracte dins del termini legal d'un mes (art. 36 LAU).${
        v.garantia_adicional
          ? ` Es pacta a més una garantia addicional de ${eur(v.garantia_adicional)}, subjecta al límit legal de dues mensualitats.`
          : ""
      }`,
    ),
    clause(
      "Sisena",
      "Subministraments i despeses",
      `Els subministraments de llum, aigua, gas i escombraries es pagaran d'acord amb el següent: <strong>${textOr(
        v.suministros,
        "a càrrec de l'arrendatari",
      )}</strong>. Les despeses ordinàries de la comunitat de propietaris seran <strong>${textOr(
        v.gastos_comunidad,
        "a càrrec de l'arrendador",
      ).toLowerCase()}</strong> i l'impost sobre béns immobles i les taxes municipals, <strong>${textOr(
        v.ibi,
        "a càrrec de l'arrendador",
      ).toLowerCase()}</strong>. Les obres de conservació i les reparacions necessàries per mantenir l'habitatge habitable són a càrrec de l'arrendador (art. 21 LAU); les petites reparacions per ús ordinari corresponen a l'arrendatari (art. 21.4 LAU).`,
    ),
    clause(
      "Setena",
      "Convivència, obres, cessió i mascotes",
      `L'habitatge l'ocuparan ${textOr(
        v.convivientes,
        "les persones signants",
      )}. Les obres de millora: <strong>${textOr(
        v.obras,
        "no permeses sense consentiment escrit",
      ).toLowerCase()}</strong>. La cessió i el subarrendament queden <strong>${textOr(
        v.subarriendo,
        "prohibits",
      ).toLowerCase()}</strong>. Les mascotes: <strong>${textOr(
        v.mascotas,
        "no permeses",
      ).toLowerCase()}</strong>. L'arrendatari es compromet a respectar el règim de propietat horitzontal, les ordenances municipals i les normes de convivència comunitària.`,
    ),
    clause(
      "Vuitena",
      "Obligacions de les parts",
      `L'arrendador lliura l'habitatge amb les instal·lacions i els serveis en funcionament i respon dels vicis ocults. L'arrendatari es compromet a destinar l'habitatge a l'ús pactat, a mantenir-lo en bon estat, a tornar-lo en acabar el contracte, a consentir les obres de conservació i a no fer obres que modifiquin la configuració de l'immoble sense consentiment escrit. L'arrendatari ${
        v.seguro_arrendatario === "Sí, obligatorio"
          ? "contractarà i mantindrà una assegurança de contingut i responsabilitat civil que haurà d'aportar a l'arrendador"
          : "podrà contractar voluntàriament una assegurança de contingut i responsabilitat civil"
      }.`,
    ),
    clause(
      "Novena",
      "Resolució i extinció",
      `Són causes de resolució les previstes a l'art. 35 LAU, en particular la falta de pagament de la renda o de les quantitats assimilades, la infracció del destí pactat i les conductes contràries a la convivència, així com la resta de causes de l'art. 27 i de la normativa aplicable. La resolució es comunicarà de manera fefaent i amb l'antelació legalment prevista.`,
    ),
    clause(
      "Desena",
      "Jurisdicció i fur",
      `Les parts se sotmeten als jutjats i tribunals del lloc de l'immoble, amb renúncia expressa a qualsevol altre fur, i a la legislació espanyola. Abans d'acudir a la via judicial podran sotmetre les seves controvèrsies a mediació o arbitratge de consum quan escaigui.`,
    ),
  ].join("");
}

export function temporalClausesCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  return [
    clause(
      "Primera",
      "Objecte i causa de la temporalitat",
      `L'arrendador cedeix a l'arrendatari l'ús de l'habitatge identificat a l'expositiu per un temps determinat i per a un ús concret: <strong>${textOr(
        v.causa_temporal,
        "ús temporal",
      )}</strong>. Les parts fan constar expressament la causa que justifica la temporalitat: <em>${textOr(
        v.causa_detalle,
        "________________________________",
      )}</em>, que constitueix el motiu determinant del contracte i no un habitatge habitual. L'arrendatari declara que no residirà de manera permanent a l'habitatge i que disposa d'un altre habitatge habitual.${
        v.uso_distinto ? ` Ús diferent de l'habitatge pactat: ${esc(v.uso_distinto)}.` : ""
      }`,
    ),
    clause(
      "Segona",
      "Durada",
      `L'arrendament es pacta des del ${d(v.fecha_inicio)} fins al ${d(
        v.fecha_fin,
      )}, sense que la durada pugui superar dotze mesos per temporada. El contracte s'extingirà automàticament en vencir, sense pròrroga forçosa ni tàcita reconducció, llevat d'acord exprés i escrit de les parts: <strong>${textOr(
        v.prorroga_temporal,
        "no prorrogable",
      ).toLowerCase()}</strong>.`,
    ),
    clause(
      "Tercera",
      "Renda i fiança",
      `La renda és de <strong>${eur(v.renta_mensual)}</strong> amb periodicitat <strong>${textOr(
        v.renta_periodo,
        "mensual",
      ).toLowerCase()}</strong>, pagadera per anticipat al compte <strong>${textOr(
        v.renta_iban,
        "________________________________",
      )}</strong>. Es lliura una fiança de <strong>${textOr(
        v.fianza_meses,
        "1 mes",
      )}</strong> de renda, que respon del compliment de les obligacions i es retorna un cop comprovat l'estat de l'habitatge i el pagament dels subministraments.`,
    ),
    clause(
      "Quarta",
      "Subministraments, neteja i conservació",
      `Subministraments: <strong>${textOr(v.suministros, "a càrrec de l'arrendatari").toLowerCase()}</strong>. Neteja final: <strong>${textOr(
        v.limpieza,
        "a càrrec de l'arrendatari",
      ).toLowerCase()}</strong>. L'arrendatari respon dels desperfectes que excedeixin el deteriorament per ús ordinari i tornarà les claus i tots els accessos el darrer dia del termini.`,
    ),
    clause(
      "Cinquena",
      "Naturalesa i normativa aplicable",
      `Aquest contracte es regeix per la Llei 29/1994, de 24 de novembre, d'arrendaments urbans, en el seu règim d'arrendament per a ús diferent del d'habitatge (art. 3 LAU), i supletòriament pel Codi civil. Les parts declaren conèixer que aquest règim no preveu pròrroga obligatòria per a l'arrendador ni dret d'adquisició preferent, i que l'habitatge no constitueix la residència habitual de l'arrendatari.`,
    ),
    clause(
      "Sisena",
      "Jurisdicció",
      `Les parts se sotmeten als jutjats i tribunals del lloc de l'immoble.`,
    ),
  ].join("");
}

export function arrasClausesCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  const tipusRaw = v.arras_tipo || "penitencials";
  const tipus = localizeChoice("ca", tipusRaw) ?? tipusRaw;
  const consequencia =
    v.incumplimiento === "Pérdida total de las arras"
      ? "l'incompliment del comprador determinarà la pèrdua de la quantitat lliurada en concepte d'arres, i el de la venedora obligarà a tornar la mateixa quantitat"
      : v.incumplimiento === "Indemnización de daños y perjuicios"
        ? "l'incompliment faculta la part que el compleixi per reclamar els danys i perjudicis causats, amb imputació de l'import lliurat"
        : "si el comprador incompleix perdrà l'import lliurat i, si incompleix la venedora, l'haurà de tornar duplicat (art. 1454 del Codi civil)";
  return [
    clause(
      "Primera",
      "Objecte del contracte",
      `La venedora es compromet a transmetre al comprador el ple domini de l'immoble descrit a l'expositiu, lliure de càrregues diferents de les expressament relacionades, i el comprador es compromet a adquirir-lo en les condicions que aquí es pacten.`,
    ),
    clause(
      "Segona",
      "Preu",
      `El preu total de la compravenda es fixa en <strong>${eur(
        v.precio_total,
      )}</strong>, que el comprador abonarà en el moment de l'atorgament de l'escriptura pública, un cop descomptada la quantitat lliurada en concepte d'arres.`,
    ),
    clause(
      "Tercera",
      "Quantitat lliurada",
      `En aquest acte el comprador lliura a la venedora <strong>${eur(
        v.arras_importe,
      )}</strong> mitjançant ${textOr(
        v.forma_pago,
        "transferència bancària",
      ).toLowerCase()}, des del compte ${textOr(v.cuenta_comprador, "________")} al compte ${textOr(
        v.cuenta_vendedor,
        "________",
      )}, i el justificant de la transferència serveix com a prova. Les parts qualifiquen aquest lliurament com a <strong>arres ${esc(
        tipus.toLowerCase(),
      )}</strong>=${
        tipusRaw === "Confirmatorias"
          ? " quantitats lliurades a compte que confirmen la compravenda i es dedueixen del preu, sense facultar el desistiment"
          : tipusRaw === "Penitenciales"
            ? " quantitats que permeten a qualsevol de les parts desistir del contracte, amb les conseqüències de l'art. 1454 del Codi civil"
            : " quantitats que garanteixen el compliment i que s'imputaran al preu com a part d'aquest"
      }.`,
    ),
    clause(
      "Quarta",
      "Termini per a l'escriptura pública",
      `Les parts es comprometen a atorgar l'escriptura pública de compravenda dins del termini màxim que finalitza el ${d(
        v.fecha_limite,
      )}, davant del notari ${textOr(
        v.notaria,
        "del municipi de l'immoble",
      )}. El comprador assumirà les despeses de notaria i inscripció i l'impost de transmissions patrimonials o IVA/AJD segons escaigui; la venedora assumirà la plusvàlua municipal i la resta de despeses que li corresponguin.`,
    ),
    clause(
      "Cinquena",
      "Finançament",
      v.financiacion && v.financiacion !== "No se pacta"
        ? `El contracte queda sotmès a la condició suspensiva que el comprador obtingui finançament hipotecari per a <strong>${esc(
            localizeChoice("ca", v.financiacion) ?? v.financiacion,
          )}</strong> del preu, en un termini de ${textOr(
            v.plazo_financiacion,
            "30 dies naturals",
          )}, en els termes de la Llei 5/2019, de 15 de març, reguladora dels contractes de crèdit immobiliari. Si la denegació del finançament s'acredita documentalment dins del termini, el contracte quedarà sense efecte i les arres es tornaran al comprador.`
        : "El comprador renuncia al benefici d'excussió i no condiciona la compravenda a l'obtenció de finançament aliè, i manifesta que té capacitat per abonar el preu íntegre.",
    ),
    clause(
      "Sisena",
      "Càrregues, estat i propietat horitzontal",
      `La venedora declara que l'immoble es troba lliure de càrregues, arrendaments i ocupants, llevat de les expressament relacionades a l'expositiu, i que les quotes de comunitat i els rebuts estan al corrent, i n'aporta certificació de l'administració. ${
        v.inmueble_propiedad_horizontal === "Sí"
          ? "L'immoble està subjecte al règim de propietat horitzontal (Llei 49/1960, de 21 de juliol) i s'adjuntaran la nota simple registral i els estatuts comunitaris."
          : ""
      } El comprador declara conèixer l'estat de l'immoble i acceptar-lo en la forma en què es lliura.`,
    ),
    clause(
      "Setena",
      "Incompliment",
      `En cas d'incompliment del termini o de les obligacions assumides, ${consequencia}. Les parts podran a més reclamar l'execució forçosa del contracte d'acord amb l'art. 1504 del Codi civil quan escaigui.`,
    ),
    clause(
      "Vuitena",
      "Impostos i forma",
      `La compravenda es documentarà en escriptura pública i inscripció al Registre de la Propietat. Les parts declaren que les dades i documents aportats són veraces i que aquest contracte recull la seva voluntat completa, sense altres condicions que les aquí escrites. Les parts se sotmeten als jutjats i tribunals del lloc de l'immoble.`,
    ),
  ].join("");
}

export function encargoClausesCa(v: Record<string, string>): string {
  v = withLocalizedChoices("ca", v);
  const comissio = v.comision_pct ? `${esc(v.comision_pct)} %` : "3 %";
  return [
    clause(
      "Primera",
      "Encàrrec i objecte",
      `El propietari encarrega a l'agència la comercialització de l'immoble descrit a l'expositiu, i l'autoritza a promocionar-lo, publicitar-lo, mostrar l'habitatge i presentar ofertes, sense que l'agència quedi facultada per signar contractes en nom del propietari ni per cobrar quantitats del comprador llevat de pacte escrit.`,
    ),
    clause(
      "Segona",
      "Preu i condicions de la venda",
      `El preu de sortida es fixa en <strong>${eur(
        v.precio_salida,
      )}</strong>. Marge de negociació autoritzat: ${textOr(
        v.precio_negociable,
        "sense marge",
      ).toLowerCase()}. Qualsevol oferta que s'aparti d'aquestes condicions es traslladarà al propietari per a la seva acceptació expressa i escrita.`,
    ),
    clause(
      "Tercera",
      "Honoraris",
      `Els honoraris de l'agència es fixen en <strong>${comissio}</strong> sobre el preu de venda efectiu, més IVA, amb un mínim de ${eur(
        v.comision_minimo,
      )} quan s'hagi pactat. Els honoraris seran abonats per <strong>${textOr(
        v.pagador_comision,
        "la venedora",
      ).toLowerCase()}</strong> i es meritaran en el moment de l'atorgament de l'escriptura pública o del contracte privat de compravenda amb arres.`,
    ),
    clause(
      "Quarta",
      "Règim d'exclusiva",
      `L'encàrrec s'atorga en règim de <strong>${textOr(
        v.exclusiva,
        "no exclusiva",
      ).toLowerCase()}</strong>, per un termini de <strong>${textOr(v.plazo_meses, "6")} mesos</strong> des de la signatura. ${textOr(
        v.renovacion,
        "No es prorroga automàticament",
      )}. En règim d'exclusiva l'agència es compromet a una activitat comercial efectiva i a informar mensualment del resultat de la comercialització.`,
    ),
    clause(
      "Cinquena",
      "Obligacions de l'agència",
      `L'agència es compromet a: (i) publicar anuncis veraços amb el preu i les característiques reals de l'immoble; (ii) no cobrar al comprador quantitats sense autorització escrita; (iii) custodiar les claus amb protocol de lliurament i devolució; (iv) mantenir la confidencialitat de les dades del propietari; (v) informar de totes les ofertes rebudes; i (vi) complir la normativa autonòmica d'agents immobiliaris i d'informació al consumidor. Despeses de publicitat i fotografia: ${textOr(
        v.gastos_marketing,
        "a càrrec de l'agència",
      ).toLowerCase()}.`,
    ),
    clause(
      "Sisena",
      "Obligacions del propietari",
      `El propietari es compromet a: (i) acreditar la seva titularitat i tenir facultats suficients; (ii) aportar la documentació indicada a l'expositiu en un termini màxim de deu dies; (iii) mantenir l'immoble en condicions de visita; (iv) comunicar les ofertes rebudes per altres vies durant la vigència de l'encàrrec; i (v) no revocar l'encàrrec en exclusiva durant el seu termini sense abonar els honoraris pactats quan hi hagi un comprador presentat per l'agència. Règim de visites: ${textOr(
        v.visitas,
        "amb cita prèvia",
      ).toLowerCase()}.`,
    ),
    clause(
      "Setena",
      "Protecció de dades i publicitat",
      `Les parts tracten les dades personals d'acord amb el Reglament (UE) 2016/679 i la Llei orgànica 3/2018. ${textOr(
        v.proteccion_datos,
        "S'autoritza la publicació de dades de l'immoble, no personals",
      )}. L'agència no publicarà el nom, el telèfon ni l'adreça exacta del propietari sense el seu consentiment exprés, i atendrà els drets d'accés, rectificació, supressió i oposició a l'adreça indicada a l'encapçalament.`,
    ),
    clause(
      "Vuitena",
      "Durada, desistiment i jurisdicció",
      `L'encàrrec finalitza per compliment, pel transcurs del termini o pel desistiment escrit de qualsevol de les parts amb quinze dies de preavís, sense perjudici dels honoraris meritats. Les parts se sotmeten als jutjats i tribunals del domicili del propietari.`,
    ),
  ].join("");
}

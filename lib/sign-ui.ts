import type { DocLang } from "./doc-lang";
import { TERMS } from "./i18n-terms";

export interface SignCopy {
  locale: string;
  portalTagline: string;
  invalidTitle: string;
  invalidText: string;
  signedEyebrow: string;
  signedTitle: string;
  signedText: (name: string) => string;
  sealLabel: string;
  verifyButton: string;
  closeText: string;
  pendingEyebrow: string;
  signer: string;
  verifiedEmail: string;
  turn: string;
  turnValue: (order: number, total: number) => string;
  guarantor: string;
  witness: string;
  documentFingerprint: string;
  expiredBadge: string;
  pendingBadge: string;
  expiredTitle: string;
  expiredText: string;
  orderTitle: string;
  orderText: (name: string) => string;
  otpLabel: string;
  otpHint: (email: string) => string;
  consent: (email: string) => string;
  signButton: string;
  signing: string;
  signatureNote: string;
  certTitle: string;
  certText: string;
  certButton: string;
  identitySentTitle: string;
  identitySentText: string;
  identityTitle: string;
  identityDesc: string;
  identitySentOn: (date: string) => string;
  rejectedTitle: string;
  rejectedDefault: string;
  docType: string;
  dni: string;
  nie: string;
  passport: string;
  front: string;
  back: string;
  selfie: string;
  selfieHint: string;
  identityConsent: string;
  sendIdentity: string;
  sending: string;
  pdfTitle: string;
  openPdf: string;
  readDoc: string;
  statusPending: string;
  statusVerified: string;
  statusRejected: string;
  statusNone: string;
  cannotTitle: string;
  backToSign: string;
  tsaTitle: string;
  tsaText: string;
  certEyebrow: string;
  certHeading: string;
  requestHashLabel: string;
  howTitle: string;
  stepDownloadBefore: string;
  downloadLink: string;
  step2: (autofirma: string, cades: string) => string;
  step3: string;
  certNote: string;
  mobileText: string;
  mobileLink: string;
  useCode: string;
  fileLabel: string;
  certConsent: string;
  sendSignature: string;
  verifying: string;
  certNote2: string;
  errorGeneric: string;
  /** Email de solicitud de firma: asunto y cuerpo con el código de un solo uso. */
  email: {
    intro: string;
    reference: string;
    cta: string;
    fallback: string;
    footer: string;
    otpIntro: (name: string) => string;
    otpNote: (days: number) => string;
  };
}

const ES: SignCopy = {
  locale: "es-ES",
  portalTagline: "Portal de contratos inmobiliarios",
  invalidTitle: "Enlace no válido",
  invalidText:
    "Este enlace de firma no existe o ya se ha usado. Pide al responsable del contrato que te envíe uno nuevo.",
  signedEyebrow: "Firma completada",
  signedTitle: "Documento firmado",
  signedText: (name) =>
    `${name}, tu firma ha quedado registrada con su huella criptográfica y su marca de tiempo. Puedes cerrar esta ventana; el responsable del contrato ya tiene el justificante.`,
  sealLabel: "Código de verificación del contrato",
  verifyButton: "Comprobar la firma",
  closeText:
    "El contrato quedará cerrado cuando firmen todas las partes. Guarda este enlace para consultarlo.",
  pendingEyebrow: "Firma pendiente",
  signer: "Firmante",
  verifiedEmail: "Email verificado",
  turn: "Turno de firma",
  turnValue: (order, total) => `${order} de ${total}`,
  guarantor: "avalista",
  witness: "testigo",
  documentFingerprint: TERMS.es.fingerprint,
  expiredBadge: "Caducado",
  pendingBadge: "Pendiente",
  expiredTitle: "Enlace caducado",
  expiredText: "Este enlace ha caducado. Pide al responsable del contrato que te envíe uno nuevo.",
  orderTitle: "Firma en orden",
  orderText: (name) =>
    `Este documento se firma por turnos: antes debe firmar ${name}. Tu enlace y tu código siguen siendo válidos, así que podrás firmar en cuanto lo haga.`,
  otpLabel: "Código de verificación",
  otpHint: (email) =>
    `Es el código de 6 dígitos que hemos enviado a ${email}. Si no lo encuentras, pide que te reenvíen la solicitud: el código solo se envía a tu correo, nunca a terceros.`,
  consent: (email) =>
    `He leído el documento y acepto firmarlo electrónicamente. Mi identidad queda acreditada por el código de un solo uso enviado a ${email}.`,
  signButton: "Firmar documento",
  signing: "Firmando…",
  signatureNote:
    "La firma se calcula con la huella SHA-256 del documento, tu identidad, la fecha y la firma anterior, y queda registrada de forma inmutable. No se puede deshacer.",
  certTitle: "¿Tienes certificado FNMT o DNIe?",
  certText:
    "Puedes firmar con tu certificado mediante AutoFirma, sin usar el código por email. La clave privada no sale de tu equipo.",
  certButton: "Firmar con mi certificado",
  identitySentTitle: "Documentación enviada",
  identitySentText:
    "Hemos recibido tu documento y tu selfie. Quedan pendientes de revisión por el responsable del contrato; puedes firmar mientras tanto.",
  identityTitle: "Verificación de identidad",
  identityDesc:
    "Para cumplir con la normativa de prevención de blanqueo de capitales necesitamos una foto del anverso y el reverso de tu documento y una selfie. Solo se usan para este contrato y se guardan en su expediente.",
  identitySentOn: (date) => `Enviada el ${date}. No hace falta que la repitas.`,
  rejectedTitle: "Revisión rechazada",
  rejectedDefault:
    "Vuelve a enviar las imágenes en buena calidad y con el documento completo.",
  docType: "Tipo de documento",
  dni: "DNI",
  nie: "NIE",
  passport: "Pasaporte",
  front: "Anverso del documento",
  back: "Reverso del documento",
  selfie: "Selfie",
  selfieHint: "De frente, con buena luz y sin gafas de sol ni gorra.",
  identityConsent:
    "Autorizo el tratamiento de estas imágenes únicamente para verificar mi identidad en este contrato.",
  sendIdentity: "Enviar documentación",
  sending: "Enviando…",
  pdfTitle: "Documento a firmar",
  openPdf: "Abrir el PDF en una pestaña nueva ↗",
  readDoc: "Leer el documento completo",
  statusPending: "Pendiente de revisión",
  statusVerified: "Identidad verificada",
  statusRejected: "Identidad rechazada",
  statusNone: "No enviada",
  cannotTitle: "No se puede firmar con certificado",
  backToSign: "Volver a la página de firma",
  tsaTitle: "Sello de tiempo no configurado",
  tsaText:
    "La TSA cualificada aún no está configurada en el servidor. La firma se guardará como CAdES-BES, sin sello de tiempo, hasta que se configure TSA_URL.",
  certEyebrow: "Firma cualificada",
  certHeading: "Firmar con tu certificado",
  requestHashLabel: "Huella de la solicitud",
  howTitle: "Cómo firmar",
  stepDownloadBefore: "Descarga la ",
  downloadLink: "solicitud de firma",
  step2: (autofirma, cades) =>
    `Abre ${autofirma} en tu ordenador, elige Firmar y el formato ${cades} (detached). Selecciona el archivo que acabas de descargar.`,
  step3: "Guarda el fichero de firma y súbelo aquí abajo. Debe ser el mismo documento y certificado.",
  certNote:
    "Tu clave privada no sale de tu equipo ni pasa por BrickSign: solo subimos el archivo de firma y comprobamos que cubre exactamente esta solicitud. Sirven los certificados de la FNMT y del DNIe: la cadena se valida contra sus raíces oficiales.",
  mobileText: "¿Firmas desde el móvil o sin lector de tarjeta?",
  mobileLink: "Usa el código de un solo uso",
  useCode: "en su lugar.",
  fileLabel: "Fichero de firma (.sig / .p7s)",
  certConsent:
    "He leído el documento y acepto firmarlo con mi certificado. La firma quedará registrada en el expediente con el titular del certificado y la fecha.",
  sendSignature: "Enviar firma",
  verifying: "Verificando firma…",
  certNote2:
    "Se comprueba la huella, la firma criptográfica, la vigencia, la cadena hasta las raíces de la FNMT o del DNIe y la revocación por OCSP o CRL. Después se pide un sello de tiempo a la TSA cualificada configurada (CAdES-T); si la TSA no responde, la firma no se registra.",
  errorGeneric:
    "No se pudo completar la operación. Revisa el enlace o pide al responsable del contrato que te envíe uno nuevo.",
  email: {
    intro: "Tienes un contrato pendiente de firma.",
    reference: "Referencia",
    cta: "Revisar y firmar",
    fallback: "Si el botón no funciona, copia este enlace:",
    footer: "Enviado con BrickSign · contrato inmobiliario electrónico",
    otpIntro: (name) => `Hola ${name}: tu código de verificación es`,
    otpNote: (days) => `Caduca junto con el enlace, a los ${days} días. No lo compartas con nadie.`,
  },
};

const CA: SignCopy = {
  locale: "ca-ES",
  portalTagline: "Portal de contractes immobiliaris",
  invalidTitle: "Enllaç no vàlid",
  invalidText:
    "Aquest enllaç de signatura no existeix o ja s'ha utilitzat. Demana al responsable del contracte que t'enviï un de nou.",
  signedEyebrow: "Signatura completada",
  signedTitle: "Document signat",
  signedText: (name) =>
    `${name}, la teva signatura ha quedat registrada amb la seva empremta criptogràfica i la seva marca de temps. Pots tancar aquesta finestra; el responsable del contracte ja té el justificant.`,
  sealLabel: "Codi de verificació del contracte",
  verifyButton: "Comprovar la signatura",
  closeText:
    "El contracte quedarà tancat quan signin totes les parts. Guarda aquest enllaç per consultar-lo.",
  pendingEyebrow: "Signatura pendent",
  signer: "Signant",
  verifiedEmail: "Correu verificat",
  turn: "Torn de signatura",
  turnValue: (order, total) => `${order} de ${total}`,
  guarantor: "avalista",
  witness: "testimoni",
  documentFingerprint: TERMS.ca.fingerprint,
  expiredBadge: "Caducat",
  pendingBadge: "Pendent",
  expiredTitle: "Enllaç caducat",
  expiredText:
    "Aquest enllaç ha caducat. Demana al responsable del contracte que t'enviï un de nou.",
  orderTitle: "Signatura per torns",
  orderText: (name) =>
    `Aquest document se signa per torns: abans ha de signar ${name}. El teu enllaç i el teu codi segueixen sent vàlids, així que podràs signar quan ho faci.`,
  otpLabel: "Codi de verificació",
  otpHint: (email) =>
    `És el codi de 6 dígits que hem enviat a ${email}. Si no el trobes, demana que et reenviïn la sol·licitud: el codi només s'envia al teu correu, mai a tercers.`,
  consent: (email) =>
    `He llegit el document i accepto signar-lo electrònicament. La meva identitat queda acreditada pel codi d'un sol ús enviat a ${email}.`,
  signButton: "Signar el document",
  signing: "Signant…",
  signatureNote:
    "La signatura es calcula amb l'empremta SHA-256 del document, la teva identitat, la data i la signatura anterior, i queda registrada de manera immutable. No es pot desfer.",
  certTitle: "Tens certificat FNMT o DNIe?",
  certText:
    "Pots signar amb el teu certificat mitjançant AutoFirma, sense utilitzar el codi per correu. La clau privada no surt del teu equip.",
  certButton: "Signar amb el meu certificat",
  identitySentTitle: "Documentació enviada",
  identitySentText:
    "Hem rebut el teu document i la teva selfie. Queden pendents de revisió pel responsable del contracte; mentrestant pots signar.",
  identityTitle: "Verificació d'identitat",
  identityDesc:
    "Per complir la normativa de prevenció del blanqueig de capitals necessitem una foto de l'anvers i el revers del teu document i una selfie. Només s'utilitzen per a aquest contracte i es guarden al seu expedient.",
  identitySentOn: (date) => `Enviada el ${date}. No cal que la tornis a enviar.`,
  rejectedTitle: "Revisió rebutjada",
  rejectedDefault:
    "Torna a enviar les imatges amb bona qualitat i amb el document complet.",
  docType: "Tipus de document",
  dni: "DNI",
  nie: "NIE",
  passport: "Passaport",
  front: "Anvers del document",
  back: "Revers del document",
  selfie: "Selfie",
  selfieHint: "De cara, amb bona llum i sense ulleres de sol ni gorra.",
  identityConsent:
    "Autoritzo el tractament d'aquestes imatges únicament per verificar la meva identitat en aquest contracte.",
  sendIdentity: "Enviar documentació",
  sending: "Enviant…",
  pdfTitle: "Document a signar",
  openPdf: "Obrir el PDF en una pestanya nova ↗",
  readDoc: "Llegir el document complet",
  statusPending: "Pendent de revisió",
  statusVerified: "Identitat verificada",
  statusRejected: "Identitat rebutjada",
  statusNone: "No enviada",
  cannotTitle: "No es pot signar amb certificat",
  backToSign: "Tornar a la pàgina de signatura",
  tsaTitle: "Segell de temps no configurat",
  tsaText:
    "La TSA qualificada encara no està configurada al servidor. La signatura es guardarà com a CAdES-BES, sense segell de temps, fins que es configuri TSA_URL.",
  certEyebrow: "Signatura qualificada",
  certHeading: "Signar amb el teu certificat",
  requestHashLabel: "Empremta de la sol·licitud",
  howTitle: "Com signar",
  stepDownloadBefore: "Descarrega la ",
  downloadLink: "sol·licitud de signatura",
  step2: (autofirma, cades) =>
    `Obre ${autofirma} al teu ordinador, tria Signar i el format ${cades} (detached). Selecciona el fitxer que acabes de descarregar.`,
  step3: "Guarda el fitxer de signatura i puja'l aquí sota. Ha de ser el mateix document i certificat.",
  certNote:
    "La teva clau privada no surt del teu equip ni passa per BrickSign: només pugem el fitxer de signatura i comprovem que cobreix exactament aquesta sol·licitud. Serveixen els certificats de la FNMT i del DNIe: la cadena es valida contra les seves arrels oficials.",
  mobileText: "Signes des del mòbil o sense lector de targeta?",
  mobileLink: "Utilitza el codi d'un sol ús",
  useCode: "en el seu lloc.",
  fileLabel: "Fitxer de signatura (.sig / .p7s)",
  certConsent:
    "He llegit el document i accepto signar-lo amb el meu certificat. La signatura quedarà registrada a l'expedient amb el titular del certificat i la data.",
  sendSignature: "Enviar signatura",
  verifying: "Verificant signatura…",
  certNote2:
    "Es comprova l'empremta, la signatura criptogràfica, la vigència, la cadena fins a les arrels de la FNMT o del DNIe i la revocació per OCSP o CRL. Després es demana un segell de temps a la TSA qualificada configurada (CAdES-T); si la TSA no respon, la signatura no es registra.",
  errorGeneric:
    "No s'ha pogut completar l'operació. Revisa l'enllaç o demana al responsable del contracte que t'enviï un de nou.",
  email: {
    intro: "Tens un contracte pendent de signatura.",
    reference: "Referència",
    cta: "Revisa i signa",
    fallback: "Si el botó no funciona, copia aquest enllaç:",
    footer: "Enviat amb BrickSign · contracte immobiliari electrònic",
    otpIntro: (name) => `Hola ${name}: el teu codi de verificació és`,
    otpNote: (days) => `Caduca amb l'enllaç, als ${days} dies. No el comparteixis amb ningú.`,
  },
};

const EN: SignCopy = {
  locale: "en-GB",
  portalTagline: "Real estate contracts portal",
  invalidTitle: "Invalid link",
  invalidText:
    "This signing link does not exist or has already been used. Ask the person responsible for the agreement to send you a new one.",
  signedEyebrow: "Signature complete",
  signedTitle: "Document signed",
  signedText: (name) =>
    `${name}, your signature has been recorded with its cryptographic fingerprint and timestamp. You can close this window; the person responsible for the agreement already has the evidence.`,
  sealLabel: "Agreement verification code",
  verifyButton: "Check the signature",
  closeText:
    "The agreement will be closed once all parties have signed. Keep this link so you can consult it.",
  pendingEyebrow: "Signature pending",
  signer: "Signatory",
  verifiedEmail: "Verified email",
  turn: "Signing turn",
  turnValue: (order, total) => `${order} of ${total}`,
  guarantor: "guarantor",
  witness: "witness",
  documentFingerprint: TERMS.en.fingerprint,
  expiredBadge: "Expired",
  pendingBadge: "Pending",
  expiredTitle: "Link expired",
  expiredText:
    "This link has expired. Ask the person responsible for the agreement to send you a new one.",
  orderTitle: "Signing in order",
  orderText: (name) =>
    `This document is signed in turns: ${name} must sign first. Your link and code remain valid, so you can sign as soon as they do.`,
  otpLabel: "Verification code",
  otpHint: (email) =>
    `This is the 6-digit code we sent to ${email}. If you cannot find it, ask for the request to be resent: the code is only sent to your email, never to third parties.`,
  consent: (email) =>
    `I have read the document and agree to sign it electronically. My identity is evidenced by the one-time code sent to ${email}.`,
  signButton: "Sign document",
  signing: "Signing…",
  signatureNote:
    "The signature is calculated from the document's SHA-256 fingerprint, your identity, the date and the previous signature, and is recorded immutably. It cannot be undone.",
  certTitle: "Do you have an FNMT or DNIe certificate?",
  certText:
    "You can sign with your certificate using AutoFirma, without the email code. Your private key never leaves your device.",
  certButton: "Sign with my certificate",
  identitySentTitle: "Documents submitted",
  identitySentText:
    "We have received your ID document and selfie. They are pending review by the person responsible for the agreement; you can sign in the meantime.",
  identityTitle: "Identity verification",
  identityDesc:
    "To comply with anti-money-laundering rules we need a photo of the front and back of your ID document and a selfie. They are used only for this agreement and kept in its file.",
  identitySentOn: (date) => `Submitted on ${date}. You do not need to send them again.`,
  rejectedTitle: "Review rejected",
  rejectedDefault: "Please resubmit the images in good quality and with the full document.",
  docType: "Document type",
  dni: "National ID (DNI)",
  nie: "Foreigner ID (NIE)",
  passport: "Passport",
  front: "Front of the document",
  back: "Back of the document",
  selfie: "Selfie",
  selfieHint: "Facing the camera, in good light and without sunglasses or a cap.",
  identityConsent:
    "I authorise the processing of these images solely to verify my identity for this agreement.",
  sendIdentity: "Submit documents",
  sending: "Sending…",
  pdfTitle: "Document to sign",
  openPdf: "Open the PDF in a new tab ↗",
  readDoc: "Read the full document",
  statusPending: "Pending review",
  statusVerified: "Identity verified",
  statusRejected: "Identity rejected",
  statusNone: "Not submitted",
  cannotTitle: "Cannot sign with a certificate",
  backToSign: "Back to the signing page",
  tsaTitle: "Timestamp not configured",
  tsaText:
    "The qualified TSA is not configured on the server yet. The signature will be saved as CAdES-BES, without a timestamp, until TSA_URL is configured.",
  certEyebrow: "Qualified signature",
  certHeading: "Sign with your certificate",
  requestHashLabel: "Request fingerprint",
  howTitle: "How to sign",
  stepDownloadBefore: "Download the ",
  downloadLink: "signing request",
  step2: (autofirma, cades) =>
    `Open ${autofirma} on your computer, choose Sign and the ${cades} format (detached). Select the file you have just downloaded.`,
  step3: "Save the signature file and upload it below. It must relate to the same document and certificate.",
  certNote:
    "Your private key never leaves your device or passes through BrickSign: we only upload the signature file and check that it covers exactly this request. FNMT and DNIe certificates are supported: the chain is validated against their official roots.",
  mobileText: "Signing on a phone or without a card reader?",
  mobileLink: "Use the one-time code",
  useCode: "instead.",
  fileLabel: "Signature file (.sig / .p7s)",
  certConsent:
    "I have read the document and agree to sign it with my certificate. The signature will be recorded in the file with the certificate holder and date.",
  sendSignature: "Send signature",
  verifying: "Verifying signature…",
  certNote2:
    "The fingerprint, cryptographic signature, validity, chain to the FNMT or DNIe roots and revocation by OCSP or CRL are checked. A timestamp is then requested from the configured qualified TSA (CAdES-T); if the TSA does not respond, the signature is not recorded.",
  errorGeneric:
    "The operation could not be completed. Check the link or ask the person responsible for the agreement to send you a new one.",
  email: {
    intro: "You have an agreement pending signature.",
    reference: "Reference",
    cta: "Review and sign",
    fallback: "If the button does not work, copy this link:",
    footer: "Sent with BrickSign · electronic property agreement",
    otpIntro: (name) => `Hello ${name}: your verification code is`,
    otpNote: (days) => `It expires with the link, in ${days} days. Do not share it with anyone.`,
  },
};

export const SIGN_COPY: Record<DocLang, SignCopy> = { es: ES, ca: CA, en: EN };

const SIGN_ERRORS: Record<string, { ca: string; en: string }> = {
  "Debes aceptar la firma del documento.": { ca: "Has d'acceptar la signatura del document.", en: "You must accept the signature of the document." },
  "Enlace de firma no válido.": { ca: "Enllaç de signatura no vàlid.", en: "Invalid signing link." },
  "Enlace de firma no válido o ya utilizado.": { ca: "Enllaç de signatura no vàlid o ja utilitzat.", en: "Invalid or already used signing link." },
  "Este documento ya está firmado por ti.": { ca: "Aquest document ja l'has signat tu.", en: "You have already signed this document." },
  "Esta solicitud de firma ya no está activa. Pide un enlace nuevo.": { ca: "Aquesta sol·licitud de signatura ja no és activa. Demana un enllaç nou.", en: "This signing request is no longer active. Ask for a new link." },
  "El enlace ha caducado. Pide uno nuevo.": { ca: "L'enllaç ha caducat. Demana'n un de nou.", en: "The link has expired. Ask for a new one." },
  "Demasiados intentos con código incorrecto. Solicita un código nuevo.": { ca: "Massa intents amb un codi incorrecte. Sol·licita un codi nou.", en: "Too many incorrect attempts. Request a new code." },
  "El código de verificación no es correcto.": { ca: "El codi de verificació no és correcte.", en: "The verification code is incorrect." },
  "Contrato no encontrado.": { ca: "Contracte no trobat.", en: "Agreement not found." },
  "Este contrato ya está cerrado.": { ca: "Aquest contracte ja està tancat.", en: "This agreement is already closed." },
  "El documento ha cambiado desde que se envió a firma. Pide al responsable que lo reenvíe.": { ca: "El document ha canviat des que es va enviar a signatura. Demana al responsable que el reenviï.", en: "The document has changed since it was sent for signature. Ask the person responsible to resend it." },
  "El documento ha cambiado desde que se envió a firma. Pide al responsable que lo reenvíe antes de firmar.": { ca: "El document ha canviat des que es va enviar a signatura. Demana al responsable que el reenviï abans de signar.", en: "The document has changed since it was sent for signature. Ask the person responsible to resend it before signing." },
  "Debes aceptar el tratamiento de tus datos para verificar tu identidad.": { ca: "Has d'acceptar el tractament de les teves dades per verificar la teva identitat.", en: "You must accept the processing of your data to verify your identity." },
  "Ya has enviado tu documentación. Está pendiente de revisión.": { ca: "Ja has enviat la teva documentació. Està pendent de revisió.", en: "You have already submitted your documents. They are pending review." },
  "Falta la selfie del firmante.": { ca: "Falta la selfie del signant.", en: "The signatory's selfie is missing." },
  "Faltan las dos caras del documento.": { ca: "Falten les dues cares del document.", en: "Both sides of the document are missing." },
  "Cada imagen debe pesar menos de 4 MB.": { ca: "Cada imatge ha de pesar menys de 4 MB.", en: "Each image must be under 4 MB." },
  "Las imágenes deben ser JPG, PNG o WebP.": { ca: "Les imatges han de ser JPG, PNG o WebP.", en: "Images must be JPG, PNG or WebP." },
  "El almacenamiento de archivos no está disponible. Avisa al responsable del contrato.": { ca: "L'emmagatzematge de fitxers no està disponible. Avisa el responsable del contracte.", en: "File storage is unavailable. Please tell the person responsible for the agreement." },
  "Adjunta el fichero de firma que ha generado AutoFirma.": { ca: "Adjunta el fitxer de signatura que ha generat AutoFirma.", en: "Attach the signature file generated by AutoFirma." },
  "El fichero de firma es demasiado grande.": { ca: "El fitxer de signatura és massa gran.", en: "The signature file is too large." },
  "El documento cambió mientras firmabas. Recarga la página y vuelve a firmar.": { ca: "El document va canviar mentre signaves. Recarrega la pàgina i torna a signar.", en: "The document changed while you were signing. Reload the page and sign again." },
};

/** Traduce los errores conocidos del servidor; si no se reconoce, da un mensaje útil. */
export function localizeSignError(lang: DocLang, message: string | undefined): string | undefined {
  if (!message || lang === "es") return message;
  const copy = SIGN_COPY[lang];
  const exact = SIGN_ERRORS[message]?.[lang];
  if (exact) return exact;
  if (message.startsWith("Firma en orden: antes debe firmar ")) {
    const name = message.slice("Firma en orden: antes debe firmar ".length).split(".")[0];
    return lang === "ca"
      ? `Signatura per torns: abans ha de signar ${name}. El teu enllaç i el teu codi segueixen sent vàlids.`
      : `Signing in order: ${name} must sign first. Your link and code remain valid.`;
  }
  if (message.startsWith("No se pudo incorporar el sello de tiempo") || message.startsWith("No se pudo obtener el sello de tiempo")) {
    return lang === "ca"
      ? "No s'ha pogut incorporar el segell de temps qualificat. La signatura no s'ha registrat; torna-ho a provar o avisa el responsable del contracte."
      : "The qualified timestamp could not be added. The signature was not recorded; try again or tell the person responsible for the agreement.";
  }
  if (message.startsWith("La firma electrónica no está disponible")) {
    return lang === "ca"
      ? "La signatura electrònica no està disponible temporalment. Avisa l'administrador; podràs signar quan es restableixi."
      : "Electronic signing is temporarily unavailable. Tell the administrator; you will be able to sign once it is restored.";
  }
  return copy.errorGeneric;
}

import type { DocLang } from "./doc-lang";

/**
 * Términos compartidos por el documento y la interfaz de firma. Evita que la
 * misma etiqueta se traduzca dos veces con textos distintos.
 */
export const TERMS: Record<
  DocLang,
  {
    fingerprint: string;
    fingerprintSha256: string;
    signature: string;
    signed: string;
    timestamp: string;
    language: string;
    nif: string;
  }
> = {
  es: {
    fingerprint: "Huella del documento",
    fingerprintSha256: "Huella SHA-256 del documento",
    signature: "Firma",
    signed: "Firmado electrónicamente",
    timestamp: "Sello de tiempo",
    language: "Idioma",
    nif: "NIF/NIE",
  },
  ca: {
    fingerprint: "Empremta del document",
    fingerprintSha256: "Empremta SHA-256 del document",
    signature: "Signatura",
    signed: "Signat electrònicament",
    timestamp: "Segell de temps",
    language: "Idioma",
    nif: "NIF/NIE",
  },
  en: {
    fingerprint: "Document fingerprint",
    fingerprintSha256: "Document SHA-256 fingerprint",
    signature: "Signature",
    signed: "Signed electronically",
    timestamp: "Timestamp",
    language: "Language",
    nif: "NIF/NIE",
  },
};

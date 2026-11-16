/**
 * Verificación de identidad del firmante (prevención de blanqueo): documento de
 * identidad por las dos caras y una selfie. Las imágenes se guardan en el bucket
 * del espacio y la agencia las revisa; el resultado (verificada o rechazada)
 * queda en el expediente del contrato.
 *
 * No hay biometría automática ni proveedor externo: la comprobación es humana,
 * con el documento a la vista, y así se declara en el expediente.
 */

export const MAX_IDENTITY_BYTES = 4 * 1024 * 1024;

export const IDENTITY_SIDES = ["front", "back", "selfie"] as const;
export type IdentitySide = (typeof IDENTITY_SIDES)[number];

export type IdentityStatus = "pending" | "verified" | "rejected";

export interface IdentityCheckRow {
  id: string;
  contract_id: string;
  request_id: string | null;
  signer_name: string;
  signer_email: string;
  signer_doc: string | null;
  doc_type: string;
  front_key: string | null;
  back_key: string | null;
  selfie_key: string | null;
  status: IdentityStatus;
  notes: string | null;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export function identityKey(
  tenantId: string,
  contractId: string,
  checkId: string,
  side: IdentitySide,
): string {
  return `identity/${tenantId}/${contractId}/${checkId}/${side}`;
}

/** Content types we accept, detected from magic bytes (never from the browser). */
export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export function detectImage(bytes: Uint8Array): ImageType | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}

export const IDENTITY_SIDE_LABEL: Record<IdentitySide, string> = {
  front: "Anverso del documento",
  back: "Reverso del documento",
  selfie: "Selfie del firmante",
};

export const IDENTITY_STATUS_LABEL: Record<IdentityStatus, string> = {
  pending: "Pendiente de revisión",
  verified: "Identidad verificada",
  rejected: "Identidad rechazada",
};

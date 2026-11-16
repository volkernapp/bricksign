import { getAppEnv, type R2Bucket } from "./env";

/** Uploaded contracts: 10 MB is plenty for a signed PDF and keeps memory sane. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

async function bucket(): Promise<R2Bucket | null> {
  return (await getAppEnv()).FILES ?? null;
}

/** Whether the deployment has object storage attached. */
export async function filesReady(): Promise<boolean> {
  return Boolean(await bucket());
}

export function documentKey(tenantId: string, contractId: string): string {
  return `contracts/${tenantId}/${contractId}.pdf`;
}

/** `%PDF-` magic bytes: the only check we can trust from a browser upload. */
export function isPdf(bytes: Uint8Array): boolean {
  return (
    bytes.length > 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export function safeFileName(name: string | null | undefined): string {
  const cleaned = (name ?? "").replace(/[\r\n"\\]/g, "").trim();
  return cleaned || "documento.pdf";
}

export async function saveDocument(key: string, bytes: Uint8Array): Promise<void> {
  const files = await bucket();
  if (!files) throw new Error("El almacenamiento de archivos no está disponible.");
  await files.put(key, bytes, { httpMetadata: { contentType: "application/pdf" } });
}

export async function readDocument(key: string): Promise<ArrayBuffer | null> {
  const files = await bucket();
  if (!files) throw new Error("El almacenamiento de archivos no está disponible.");
  const object = await files.get(key);
  if (!object) return null;
  return object.arrayBuffer();
}

/* Generic objects (identity documents) share the same bucket. */

export async function saveObject(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  const files = await bucket();
  if (!files) throw new Error("El almacenamiento de archivos no está disponible.");
  await files.put(key, bytes, { httpMetadata: { contentType } });
}

export async function readObject(key: string): Promise<Uint8Array | null> {
  const files = await bucket();
  if (!files) throw new Error("El almacenamiento de archivos no está disponible.");
  const object = await files.get(key);
  if (!object) return null;
  return new Uint8Array(await object.arrayBuffer());
}

export async function removeDocument(key: string): Promise<void> {
  const files = await bucket();
  if (!files) return;
  await files.delete(key);
}

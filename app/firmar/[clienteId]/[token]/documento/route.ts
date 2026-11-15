import { readDocument, safeFileName } from "@/lib/documents";
import { sha256Hex } from "@/lib/hash";
import { getTenant, tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

/**
 * Serves the PDF attached to a signature request. The unguessable token is the
 * authorisation: the signer must be able to read what they are signing.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ clienteId: string; token: string }> },
) {
  const { clienteId, token } = await params;
  const tenant = await getTenant(clienteId);
  if (!tenant) return new Response("No encontrado", { status: 404 });

  const db = tenantDb(tenant);
  const request = await db.getSignatureRequestByToken(await sha256Hex(token));
  if (!request) return new Response("Enlace no válido", { status: 404 });

  const contract = await db.get(request.contract_id);
  if (!contract?.file_key) return new Response("No encontrado", { status: 404 });

  const bytes = await readDocument(contract.file_key);
  if (!bytes) return new Response("No encontrado", { status: 404 });

  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFileName(contract.file_name)}"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}

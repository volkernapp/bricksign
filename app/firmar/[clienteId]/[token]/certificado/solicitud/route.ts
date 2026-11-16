import { prepareCertificateSigning } from "@/lib/signature-engine";
import { getTenant } from "@/lib/tenants";

export const dynamic = "force-dynamic";

/**
 * The exact bytes the signer must sign with their certificate. It is generated
 * from the same state the server verifies later, so a stale link can never be
 * signed against a different document.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ clienteId: string; token: string }> },
) {
  const { clienteId, token } = await params;
  const tenant = await getTenant(clienteId);
  const prepared = tenant ? await prepareCertificateSigning(tenant.id, token) : null;
  if (!prepared?.ok || !prepared.payload) {
    return new Response(prepared?.error ?? "Enlace de firma no válido.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  return new Response(prepared.payload, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="solicitud-bricksign.txt"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

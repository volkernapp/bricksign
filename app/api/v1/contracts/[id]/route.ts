import { authenticateApiKey, json } from "@/lib/api-keys";
import { renderContract } from "@/lib/contract-service";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { pendingSignatures } from "@/lib/signature-engine";
import { tenantPlan, tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const limit = await consumeRateLimit("tenant", auth.key.id);
  if (!limit.allowed) return rateLimitExceeded(limit);
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return json({ error: "El plan actual no incluye acceso a la API." }, 403);

  const { id } = await params;
  const db = tenantDb(auth.tenant);
  const contract = await db.get(id);
  if (!contract) return json({ error: "Contrato no encontrado." }, 404);

  const [{ docHash, values }, signatures, links] = await Promise.all([
    renderContract(auth.tenant, contract),
    db.listSignatures(contract.id),
    pendingSignatures(auth.tenant, contract),
  ]);

  return json({
    id: contract.id,
    type: contract.type,
    status: contract.status,
    title: contract.title,
    source: contract.source,
    file_name: contract.file_name,
    data: values,
    doc_hash: docHash,
    immutable: Boolean(contract.immutable),
    created_at: contract.created_at,
    updated_at: contract.updated_at,
    signed_at: contract.signed_at,
    signature_provider: contract.signature_provider,
    // Per-signer links so a portal can embed the signing widget in place.
    signing_links: links
      .filter((link) => link.status === "pending")
      .map((link) => ({
        name: link.name,
        email: link.email,
        role: link.role,
        order: link.order,
        url: link.link,
        embed_url: `${link.link}?embed=1`,
      })),
    signatures: signatures.map((signature) => ({
      signer: signature.signer_name,
      email: signature.signer_email,
      method: signature.method,
      provider: signature.provider,
      hash: signature.hash,
      prev_hash: signature.prev_hash,
      signed_at: signature.completed_at,
    })),
  }, 200, rateLimitHeaders(limit));
}

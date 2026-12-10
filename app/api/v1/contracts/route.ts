import { authenticateApiKey, json } from "@/lib/api-keys";
import { createDraft } from "@/lib/contract-service";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { tenantPlan, tenantDb } from "@/lib/tenants";
import type { ContractTypeId } from "@/lib/tenant-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const quota = await consumeRateLimit("tenant", auth.key.id);
  if (!quota.allowed) return rateLimitExceeded(quota);
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return json({ error: "El plan actual no incluye acceso a la API." }, 403);

  const url = new URL(request.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 50) || 50, 200);
  const status = url.searchParams.get("status");
  const db = tenantDb(auth.tenant);
  const contracts = await db.list(limit);
  const filtered = status ? contracts.filter((contract) => contract.status === status) : contracts;

  return json({
    workspace: { id: auth.tenant.id, name: auth.tenant.name },
    count: filtered.length,
    contracts: filtered.map((contract) => ({
      id: contract.id,
      type: contract.type,
      status: contract.status,
      title: contract.title,
      created_at: contract.created_at,
      signed_at: contract.signed_at,
      doc_hash: contract.doc_hash,
      immutable: Boolean(contract.immutable),
    })),
  }, 200, rateLimitHeaders(quota));
}

export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const quota = await consumeRateLimit("tenant", auth.key.id);
  if (!quota.allowed) return rateLimitExceeded(quota);
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return json({ error: "El plan actual no incluye acceso a la API." }, 403);

  let body: { type?: string; data?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return json({ error: "JSON no válido." }, 400);
  }
  if (!body.type) return json({ error: "Falta `type`." }, 400);

  const result = await createDraft({
    tenant: auth.tenant,
    plan,
    userSub: `api:${auth.key.id}`,
    userName: auth.key.name,
    typeId: body.type as ContractTypeId,
    data: body.data ?? {},
  });
  if (!result.ok) return json({ error: result.error, errors: result.errors }, 422);

  const db = tenantDb(auth.tenant);
  const created = result.contractId ? await db.get(result.contractId) : null;
  return json(
    {
      id: result.contractId,
      status: created?.status ?? "draft",
      title: created?.title,
      doc_hash: created?.doc_hash,
      url: `/app/contratos/${result.contractId}`,
    },
    201,
    rateLimitHeaders(quota),
  );
}

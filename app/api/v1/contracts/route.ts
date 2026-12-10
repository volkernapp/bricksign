import { authenticateApiKey, json, jsonText } from "@/lib/api-keys";
import { createDraft } from "@/lib/contract-service";
import { sha256Hex } from "@/lib/hash";
import { claimIdempotency, completeIdempotency } from "@/lib/idempotency";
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
    body = (await request.json()) as { type?: string; data?: Record<string, unknown> };
  } catch {
    return json({ error: "JSON no válido." }, 400);
  }
  if (!body.type) return json({ error: "Falta `type`." }, 400);

  // Con Idempotency-Key, un reintento devuelve la respuesta de la primera
  // llamada en vez de crear otro contrato.
  const idempotencyKey = (request.headers.get("idempotency-key") ?? "").trim();
  const idempotency = idempotencyKey
    ? {
        scope: `tenant:${auth.key.id}`,
        key: idempotencyKey,
        requestHash: await sha256Hex(JSON.stringify(body)),
      }
    : null;
  if (idempotency) {
    const claim = await claimIdempotency(idempotency);
    if (claim.kind === "replay") return jsonText(claim.body, claim.status, rateLimitHeaders(quota));
    if (claim.kind === "conflict") {
      return json({ error: "La Idempotency-Key ya se usó con otro contenido." }, 422);
    }
    if (claim.kind === "in_flight") {
      return json(
        { error: "Ya hay una petición en curso con esa Idempotency-Key." },
        409,
        { "Retry-After": "1" },
      );
    }
  }

  const result = await createDraft({
    tenant: auth.tenant,
    plan,
    userSub: `api:${auth.key.id}`,
    userName: auth.key.name,
    typeId: body.type as ContractTypeId,
    data: body.data ?? {},
  });
  if (!result.ok) {
    const failure = { error: result.error, errors: result.errors };
    if (idempotency) {
      await completeIdempotency({
        ...idempotency,
        status: 422,
        body: JSON.stringify(failure, null, 2),
      });
    }
    return json(failure, 422);
  }

  const db = tenantDb(auth.tenant);
  const created = result.contractId ? await db.get(result.contractId) : null;
  const payload = {
    id: result.contractId,
    status: created?.status ?? "draft",
    title: created?.title,
    doc_hash: created?.doc_hash,
    url: `/app/contratos/${result.contractId}`,
  };
  if (idempotency) {
    await completeIdempotency({
      ...idempotency,
      status: 201,
      body: JSON.stringify(payload, null, 2),
    });
  }
  return json(payload, 201, rateLimitHeaders(quota));
}

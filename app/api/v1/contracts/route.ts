import { authenticateApiRequest, authenticateApiKey, isTenantCaller, json, jsonText } from "@/lib/api-keys";
import { createDraft } from "@/lib/contract-service";
import { sha256Hex } from "@/lib/hash";
import { claimIdempotency, completeIdempotency } from "@/lib/idempotency";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { getTenantByExternalId, tenantPlan, tenantDb, type TenantRow } from "@/lib/tenants";
import { recordPlatformUse } from "@/lib/platform-keys";
import type { Plan } from "@/lib/plans";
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
  const caller = await authenticateApiRequest(request);
  if (!caller) return json({ error: "Clave de API no válida o revocada." }, 401);

  // Rate limit por tipo de clave: plataforma 600/min, cuenta 60/min.
  const rateKind = caller.kind === "platform" ? "platform" : "tenant";
  const rateKey = caller.key.id;
  const quota = await consumeRateLimit(rateKind, rateKey);
  if (!quota.allowed) return rateLimitExceeded(quota);

  let body: { type?: string; data?: Record<string, unknown>; external_id?: string };
  try {
    body = (await request.json()) as {
      type?: string;
      data?: Record<string, unknown>;
      external_id?: string;
    };
  } catch {
    return json({ error: "JSON no válido." }, 400);
  }
  if (!body.type) return json({ error: "Falta `type`." }, 400);

  // Resolver la cuenta. La clave de plataforma la identifica por `external_id`
  // en el cuerpo; la de cuenta usa la suya propia y exige `plan.api_access`.
  let tenant: TenantRow | null = null;
  let plan: Plan | null = null;
  if (caller.kind === "platform") {
    const externalId = String(body.external_id ?? "").trim();
    if (!externalId) {
      return json({ error: "Falta `external_id`." }, 400);
    }
    tenant = await getTenantByExternalId(externalId);
    if (!tenant) {
      await recordPlatformUse({
        keyId: caller.key.id,
        tenantId: null,
        route: new URL(request.url).pathname,
      });
      return json({ error: "Cuenta no encontrada." }, 404);
    }
    plan = await tenantPlan(tenant);
    await recordPlatformUse({
      keyId: caller.key.id,
      tenantId: tenant.id,
      route: new URL(request.url).pathname,
    });
  } else {
    if (isTenantCaller(caller)) {
      const callerPlan = await tenantPlan(caller.tenant);
      if (!callerPlan.api_access) {
        return json({ error: "El plan actual no incluye acceso a la API." }, 403);
      }
      tenant = caller.tenant;
      plan = callerPlan;
    } else {
      return json({ error: "Clave de API no válida o revocada." }, 401);
    }
  }

  // Con Idempotency-Key, un reintento devuelve la respuesta de la primera
  // llamada en vez de crear otro contrato.
  const idempotencyKey = (request.headers.get("idempotency-key") ?? "").trim();
  const idempotency = idempotencyKey
    ? {
        scope: caller.kind === "platform" ? `platform:${caller.key.id}:${tenant!.id}` : `tenant:${caller.key.id}`,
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
      return json({ error: "Ya hay una petición en curso con esa Idempotency-Key." }, 409);
    }
  }

  if (!tenant || !plan) return json({ error: "Cuenta no encontrada." }, 404);

  const result = await createDraft({
    tenant,
    plan,
    userSub: `api:${caller.key.id}`,
    userName: caller.key.name,
    typeId: body.type as ContractTypeId,
    data: body.data ?? {},
  });
  if (!result.ok) {
    // El plan sin el modelo pide mejora de plan (402); la cuota agotada se
    // reintenta cuando se renueva el periodo (429 + Retry-After). El resto son
    // errores de validación (422).
    const status =
      result.code === "plan_type"
        ? 402
        : result.code === "quota"
          ? 429
          : 422;
    const failure = { error: result.error, errors: result.errors, code: result.code };
    const extraHeaders: Record<string, string> = {};
    if (status === 429) {
      // Segundos que quedan hasta el primer día del mes siguiente, cuando se
      // renueva la cuota mensual.
      const now = new Date();
      const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
      const retryAfter = Math.max(Math.ceil((nextMonth.getTime() - now.getTime()) / 1000), 1);
      extraHeaders["Retry-After"] = String(retryAfter);
    }
    if (idempotency) {
      await completeIdempotency({
        ...idempotency,
        status,
        body: JSON.stringify(failure, null, 2),
      });
    }
    return json(failure, status, extraHeaders);
  }

  const db = tenantDb(tenant);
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

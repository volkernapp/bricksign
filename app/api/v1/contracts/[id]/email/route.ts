import { authenticateApiKey, json } from "@/lib/api-keys";
import { audit } from "@/lib/audit";
import { counterpartyName, primaryEmail, renderContract } from "@/lib/contract-service";
import { getAppOrigin } from "@/lib/env";
import { contractEmailHtml, sendEmail } from "@/lib/mailjet";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { tenantPlan, tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  let body: { to?: string; message?: string } = {};
  try {
    body = (await request.json()) as { to?: string; message?: string };
  } catch {
    body = {};
  }

  const { values } = await renderContract(auth.tenant, contract);
  const to = body.to?.trim() || primaryEmail(values);
  if (!to) return json({ error: "Indica `to` o incluye un email en los datos del contrato." }, 400);

  const origin = await getAppOrigin();
  const result = await sendEmail({
    tenantId: auth.tenant.id,
    contractId: contract.id,
    to,
    toName: counterpartyName(values),
    subject: `${auth.tenant.name} · ${contract.title}`,
    html: contractEmailHtml({
      tenantName: auth.tenant.name,
      contractTitle: contract.title,
      contractId: contract.id,
      ctaUrl: `${origin}/app/contratos/${contract.id}`,
      brandColor: auth.tenant.brand_color,
      message: body.message,
    }),
  });

  await audit({
    tenantId: auth.tenant.id,
    actorSub: `api:${auth.key.id}`,
    action: "contract.email_sent",
    entity: "contract",
    entityId: contract.id,
    meta: { to, ok: result.ok },
  });

  if (!result.ok) return json({ error: result.error, configured: result.configured }, 502);
  return json({ ok: true, to, provider_id: result.providerId }, 200, rateLimitHeaders(limit));
}

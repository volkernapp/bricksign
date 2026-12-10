import { authenticateApiRequest, isTenantCaller, json } from "@/lib/api-keys";
import { getPlans, planAllowedTypes } from "@/lib/plans";
import { recordPlatformUse } from "@/lib/platform-keys";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { tenantPlan } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const caller = await authenticateApiRequest(request);
  if (!caller) return json({ error: "Clave de API no válida o revocada." }, 401);
  const limit = await consumeRateLimit(caller.kind, caller.key.id);
  if (!limit.allowed) return rateLimitExceeded(limit);
  if (isTenantCaller(caller)) {
    const plan = await tenantPlan(caller.tenant);
    if (!plan.api_access) {
      return json({ error: "El plan actual no incluye acceso a la API." }, 403);
    }
  }

  const plans = await getPlans();
  if (caller.kind === "platform") {
    await recordPlatformUse({ keyId: caller.key.id, route: "/v1/plans" });
  }
  return json({
    planes: plans.map((item) => {
      const types = planAllowedTypes(item);
      return {
        plan_id: item.id,
        nombre: item.name,
        tipos: types,
        incluye_contratos: types.length > 0,
        // -1 significa sin límite, como en el resto de BrickSign.
        limite_mensual: item.max_contracts_month,
        api_access: Boolean(item.api_access),
        firma_cualificada: Boolean(item.qualified_signature),
      };
    }),
  }, 200, rateLimitHeaders(limit));
}

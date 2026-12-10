import { authenticateApiKey, json } from "@/lib/api-keys";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { planAllowedTypes } from "@/lib/plans";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { tenantPlan } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const limit = await consumeRateLimit("tenant", auth.key.id);
  if (!limit.allowed) return rateLimitExceeded(limit);
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return json({ error: "El plan actual no incluye acceso a la API." }, 403);

  const allowed = planAllowedTypes(plan);
  return json({
    plan: plan.id,
    types: CONTRACT_TYPES.map((type) => ({
      id: type.id,
      label: type.label,
      description: type.description,
      legal_basis: type.legalBasis,
      included_in_plan: allowed.includes(type.id),
      sections: type.sections.map((section) => ({
        id: section.id,
        title: section.title,
        fields: section.fields.map((field) => ({
          name: field.name,
          label: field.label,
          type: field.type,
          required: Boolean(field.required),
          options: field.options ?? null,
        })),
      })),
    })),
  }, 200, rateLimitHeaders(limit));
}

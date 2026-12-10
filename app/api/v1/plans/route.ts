import { authenticateApiKey, json } from "@/lib/api-keys";
import { getPlans, planAllowedTypes } from "@/lib/plans";
import { tenantPlan } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return json({ error: "El plan actual no incluye acceso a la API." }, 403);

  const plans = await getPlans();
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
  });
}

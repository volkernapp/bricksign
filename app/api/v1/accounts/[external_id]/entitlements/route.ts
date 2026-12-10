import { authenticateApiKey, json } from "@/lib/api-keys";
import { currentPeriod } from "@/lib/db";
import { mailjetConfig } from "@/lib/mailjet";
import { planAllowedTypes } from "@/lib/plans";
import { signingKeyStatus } from "@/lib/signature-engine";
import { contractsThisMonth, getTenantByExternalId, tenantPlan } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ external_id: string }> },
) {
  const auth = await authenticateApiKey(request);
  if (!auth) return json({ error: "Clave de API no válida o revocada." }, 401);
  const callerPlan = await tenantPlan(auth.tenant);
  if (!callerPlan.api_access) {
    return json({ error: "El plan actual no incluye acceso a la API." }, 403);
  }

  const { external_id } = await params;
  const tenant = await getTenantByExternalId(external_id);
  // Mientras no exista la clave de plataforma, una clave de cuenta solo puede
  // consultar su propia cuenta. El 404 evita confirmar que otra existe.
  if (!tenant || tenant.id !== auth.tenant.id) {
    return json({ error: "Cuenta no encontrada." }, 404);
  }

  const [plan, usados, keyStatus, mailjet] = await Promise.all([
    tenantPlan(tenant),
    contractsThisMonth(tenant),
    signingKeyStatus(),
    mailjetConfig(),
  ]);

  const tipos = planAllowedTypes(plan);
  const limite = plan.max_contracts_month;
  const ilimitado = limite < 0;
  const restantes = ilimitado ? null : Math.max(limite - usados, 0);

  const firmaCualificada =
    Boolean(plan.qualified_signature) && keyStatus === "ready" && mailjet.configured;

  const suscripcion = (tenant.subscription_status ?? "").toLowerCase();
  const cancelada = suscripcion === "canceled" || suscripcion === "cancelled";
  const motivo =
    tenant.status === "suspended"
      ? "suscripcion_suspendida"
      : cancelada
        ? "suscripcion_cancelada"
        : tipos.length === 0
          ? "plan_no_incluye"
          : !ilimitado && usados >= limite
            ? "cuota_agotada"
            : firmaCualificada
              ? null
              : "sin_firma_cualificada";

  // Sin firma cualificada el contrato se puede redactar, pero no sellar: el
  // módulo sigue abierto y Volkern avisa con `motivo`.
  const habilitado = motivo === null || motivo === "sin_firma_cualificada";

  return json({
    external_id: tenant.external_id,
    plan_id: plan.id,
    plan_nombre: plan.name,
    api_access: Boolean(plan.api_access),
    suscripcion: {
      proveedor: "stripe",
      estado: tenant.subscription_status,
      renueva_en: tenant.current_period_end,
    },
    contratos: {
      habilitado,
      motivo,
      limite_mensual: limite,
      usado_mes: usados,
      restantes,
      periodo: currentPeriod(),
    },
    firma_cualificada: firmaCualificada,
  });
}

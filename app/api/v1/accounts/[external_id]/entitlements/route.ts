import { authenticateApiRequest, isTenantCaller, json } from "@/lib/api-keys";
import { currentPeriod } from "@/lib/db";
import { mailjetConfig } from "@/lib/mailjet";
import { planAllowedTypes } from "@/lib/plans";
import { recordPlatformUse } from "@/lib/platform-keys";
import { consumeRateLimit, rateLimitExceeded, rateLimitHeaders } from "@/lib/rate-limit";
import { signingKeyStatus } from "@/lib/signature-engine";
import { contractsThisMonth, getTenantByExternalId, tenantPlan } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ external_id: string }> },
) {
  const caller = await authenticateApiRequest(request);
  if (!caller) return json({ error: "Clave de API no válida o revocada." }, 401);
  const limit = await consumeRateLimit(caller.kind, caller.key.id);
  if (!limit.allowed) return rateLimitExceeded(limit);
  if (isTenantCaller(caller)) {
    const callerPlan = await tenantPlan(caller.tenant);
    if (!callerPlan.api_access) {
      return json({ error: "El plan actual no incluye acceso a la API." }, 403);
    }
  }

  const { external_id } = await params;
  const tenant = await getTenantByExternalId(external_id);
  // Una clave de cuenta solo puede consultar la suya. El 404 evita confirmar
  // que la otra existe; la clave de plataforma sí llega a cualquier cuenta.
  if (isTenantCaller(caller) && tenant?.id !== caller.tenant.id) {
    return json({ error: "Cuenta no encontrada." }, 404);
  }
  if (caller.kind === "platform") {
    await recordPlatformUse({
      keyId: caller.key.id,
      tenantId: tenant?.id ?? null,
      route: new URL(request.url).pathname,
    });
  }
  // La clave de plataforma atiende a cualquier cuenta: si no existe, se
  // responde 409 para que Volkern lo traduzca a "todavía no está dada de
  // alta". Con clave de cuenta se mantiene 404 para no revelar cuentas
  // ajenas.
  if (!tenant) {
    return json(
      { error: "Cuenta no encontrada." },
      caller.kind === "platform" ? 409 : 404,
    );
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
  }, 200, rateLimitHeaders(limit));
}

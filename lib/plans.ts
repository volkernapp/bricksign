import { all, ensureSchema, one } from "./db";
import type { ContractTypeId } from "./tenant-db";

export interface Plan {
  id: string;
  name: string;
  tagline: string | null;
  price_cents: number;
  currency: string;
  max_contracts_month: number;
  max_users: number;
  qualified_signature: number;
  branding: number;
  api_access: number;
  allowed_types: string;
  features: string;
  stripe_price_id: string | null;
  /** Price de Stripe del modo de prueba, para no pisar el de Live. */
  stripe_test_price_id: string | null;
  /** Price anual: doce meses al precio de diez (dos meses gratis). */
  stripe_yearly_price_id: string | null;
  stripe_test_yearly_price_id: string | null;
  active: number;
  position: number;
  cost_note: string | null;
}

export function planFeatures(plan: Plan): string[] {
  try {
    const parsed = JSON.parse(plan.features);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function planAllowedTypes(plan: Plan): ContractTypeId[] {
  try {
    const parsed = JSON.parse(plan.allowed_types);
    return Array.isArray(parsed) ? (parsed as ContractTypeId[]) : [];
  } catch {
    return [];
  }
}

export type BillingInterval = "month" | "year";

/** Meses que se regalan al pagar el año completo. */
export const ANNUAL_FREE_MONTHS = 2;

/**
 * Importe que se cobra según el periodo: el mes suelto o doce meses al precio
 * de diez (los dos meses de gracia del plan anual). Siempre sin IVA.
 */
export function planAmountCents(
  plan: Pick<Plan, "price_cents">,
  interval: BillingInterval = "month",
): number {
  return interval === "year" ? plan.price_cents * (12 - ANNUAL_FREE_MONTHS) : plan.price_cents;
}

export function formatPrice(cents: number, currency = "EUR"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export async function getPlans(activeOnly = true): Promise<Plan[]> {
  await ensureSchema();
  return all<Plan>(
    `SELECT * FROM plans ${activeOnly ? "WHERE active = 1" : ""} ORDER BY position ASC, price_cents ASC`,
  );
}

export async function getPlan(id: string): Promise<Plan | null> {
  await ensureSchema();
  return one<Plan>(`SELECT * FROM plans WHERE id = ?`, [id]);
}

export interface PlanLimitResult {
  ok: boolean;
  reason?: string;
  /** Código de error para la API: `plan_type` (el plan no incluye el modelo) o
     `quota` (cuota mensual agotada). */
  code?: "plan_type" | "quota";
}

export function checkContractAllowed(
  plan: Plan,
  type: ContractTypeId,
  contractsThisMonth: number,
): PlanLimitResult {
  const allowed = planAllowedTypes(plan);
  if (!allowed.includes(type)) {
    return {
      ok: false,
      code: "plan_type",
      reason: `Tu plan ${plan.name} sólo permite estos contratos: ${allowed.join(", ") || "ninguno"}. Mejora a Premium para el resto de modelos.`,
    };
  }
  if (plan.max_contracts_month >= 0 && contractsThisMonth >= plan.max_contracts_month) {
    return {
      ok: false,
      code: "quota",
      reason: `Has alcanzado el límite de ${plan.max_contracts_month} contratos al mes del plan ${plan.name}. Mejora tu plan para seguir creando contratos.`,
    };
  }
  return { ok: true };
}

export function checkSignatureAllowed(plan: Plan): PlanLimitResult {
  if (!plan.qualified_signature) {
    return {
      ok: false,
      reason:
        "La firma electrónica está incluida en Premium y Agencia. En el plan Gratis puedes generar el borrador y descargarlo para firma manual.",
    };
  }
  return { ok: true };
}

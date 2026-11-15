import { getAppOrigin } from "@/lib/env";
import { getSessionUser, getTenantContext, isSameOrigin } from "@/lib/auth";
import { json } from "@/lib/api-keys";
import { createDraft } from "@/lib/contract-service";
import type { ContractTypeId } from "@/lib/tenant-db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = await getAppOrigin();
  if (!isSameOrigin(request, origin)) {
    return json({ error: "Origen no permitido." }, 403);
  }
  const user = await getSessionUser();
  if (!user) return json({ error: "Inicia sesión para crear contratos." }, 401);
  const context = await getTenantContext();
  if (!context) return json({ error: "No hay espacio de trabajo activo." }, 403);

  let body: { type?: string; data?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Cuerpo de la petición no válido." }, 400);
  }
  if (!body.type) return json({ error: "Falta el tipo de contrato." }, 400);

  const result = await createDraft({
    tenant: context.tenant,
    plan: context.plan,
    userSub: user.sub,
    userName: user.name,
    typeId: body.type as ContractTypeId,
    data: body.data ?? {},
  });
  if (!result.ok) return json({ error: result.error, errors: result.errors }, 422);
  return json({ id: result.contractId }, 201);
}

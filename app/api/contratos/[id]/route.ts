import { getAppOrigin } from "@/lib/env";
import { getSessionUser, getTenantContext, isSameOrigin } from "@/lib/auth";
import { json } from "@/lib/api-keys";
import { updateDraft } from "@/lib/contract-service";
import { tenantDb } from "@/lib/tenants";
import type { ContractTypeId } from "@/lib/tenant-db";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = await getAppOrigin();
  if (!isSameOrigin(request, origin)) return json({ error: "Origen no permitido." }, 403);
  const user = await getSessionUser();
  if (!user) return json({ error: "Inicia sesión." }, 401);
  const context = await getTenantContext();
  if (!context) return json({ error: "Sin espacio de trabajo." }, 403);

  const { id } = await params;
  const db = tenantDb(context.tenant);
  const contract = await db.get(id);
  if (!contract) return json({ error: "Contrato no encontrado." }, 404);

  let body: { type?: string; data?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Cuerpo no válido." }, 400);
  }

  const result = await updateDraft({
    tenant: context.tenant,
    contract,
    userSub: user.sub,
    typeId: (body.type ?? contract.type) as ContractTypeId,
    data: body.data ?? {},
  });
  if (!result.ok) return json({ error: result.error, errors: result.errors }, 422);
  return json({ id: result.contractId });
}

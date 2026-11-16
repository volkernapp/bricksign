import { canAccessContract } from "@/lib/access";
import { getSessionUser, getTenantContext } from "@/lib/auth";
import { readObject } from "@/lib/documents";
import { detectImage, IDENTITY_SIDES, type IdentitySide } from "@/lib/identity";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

/** Serves one identity image to the agency that owns the contract. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; checkId: string; side: string }> },
) {
  const user = await getSessionUser();
  if (!user) return new Response("Inicia sesión", { status: 401 });
  const context = await getTenantContext();
  if (!context) return new Response("Sin espacio de trabajo", { status: 403 });

  const { id, checkId, side } = await params;
  if (!IDENTITY_SIDES.includes(side as IdentitySide)) {
    return new Response("No encontrado", { status: 404 });
  }

  const db = tenantDb(context.tenant);
  const contract = await db.get(id);
  if (!contract) return new Response("No encontrado", { status: 404 });
  if (!canAccessContract(context, contract)) return new Response("No encontrado", { status: 404 });

  const check = await db.getIdentityCheck(checkId);
  if (!check || check.contract_id !== contract.id) {
    return new Response("No encontrado", { status: 404 });
  }
  const key =
    side === "front" ? check.front_key : side === "back" ? check.back_key : check.selfie_key;
  if (!key) return new Response("No encontrado", { status: 404 });

  const bytes = await readObject(key);
  if (!bytes) return new Response("No encontrado", { status: 404 });
  const contentType = detectImage(bytes) ?? "application/octet-stream";

  return new Response(bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${side}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}

import { canAccessContract } from "@/lib/access";
import { getSessionUser, getTenantContext } from "@/lib/auth";
import { readDocument, safeFileName } from "@/lib/documents";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

/** Serves the original PDF to the client that owns the contract. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Inicia sesión", { status: 401 });
  const context = await getTenantContext();
  if (!context) return new Response("Sin espacio de trabajo", { status: 403 });

  const { id } = await params;
  const contract = await tenantDb(context.tenant).get(id);
  if (!contract?.file_key) return new Response("No encontrado", { status: 404 });
  if (!canAccessContract(context, contract)) return new Response("No encontrado", { status: 404 });

  const bytes = await readDocument(contract.file_key);
  if (!bytes) return new Response("No encontrado", { status: 404 });

  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeFileName(contract.file_name)}"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}

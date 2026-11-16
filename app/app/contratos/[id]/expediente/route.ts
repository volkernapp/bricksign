import { canAccessContract } from "@/lib/access";
import { getSessionUser, getTenantContext } from "@/lib/auth";
import { buildExpediente } from "@/lib/expediente";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

/** One ZIP with the document, signatures, receipt, audit trail and emails. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Inicia sesión", { status: 401 });
  const context = await getTenantContext();
  if (!context) return new Response("Sin espacio de trabajo", { status: 403 });

  const { id } = await params;
  const contract = await tenantDb(context.tenant).get(id);
  if (!contract) return new Response("No encontrado", { status: 404 });
  if (!canAccessContract(context, contract)) return new Response("No encontrado", { status: 404 });

  const { fileName, bytes } = await buildExpediente(context.tenant, contract);

  // The zip builder returns a plain ArrayBuffer-backed view; TypeScript's DOM
  // lib wants that exact flavour for a Response body.
  return new Response(bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}

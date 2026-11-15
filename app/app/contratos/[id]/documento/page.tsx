import Link from "next/link";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { requireTenantContext } from "@/lib/auth";
import { renderContract } from "@/lib/contract-service";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export default async function ContractDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenant } = await requireTenantContext();
  const db = tenantDb(tenant);
  const contract = await db.get(id);
  if (!contract) notFound();
  const { html, docHash } = await renderContract(tenant, contract);

  return (
    <div>
      <div className="no-print row-between" style={{ marginBottom: 16 }}>
        <div>
          <p className="eyebrow">Documento</p>
          <h2 style={{ fontSize: "1.3rem", marginTop: 2 }}>{contract.title}</h2>
          <p className="tiny muted mono">SHA-256 {docHash.slice(0, 32)}…</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link href={`/app/contratos/${contract.id}`} className="btn btn-ghost btn-sm">
            Volver al contrato
          </Link>
          <PrintButton />
        </div>
      </div>
      <div
        className="doc-wrap"
        /* Server-rendered from escaped values. */
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

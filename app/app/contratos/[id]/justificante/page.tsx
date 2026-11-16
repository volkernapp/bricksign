import Link from "next/link";
import { redirect } from "next/navigation";

import { PrintButton } from "@/components/print-button";
import { SignatureReceipt } from "@/components/signature-receipt";
import { canAccessContract } from "@/lib/access";
import { requireTenantContext } from "@/lib/auth";
import { getContractType } from "@/lib/contracts";
import { getAppOrigin } from "@/lib/env";
import { getSeal, verifyEvidence } from "@/lib/signature-engine";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Justificante de firma" };

export default async function JustificantePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireTenantContext();
  const { tenant } = context;
  const contract = await tenantDb(tenant).get(id);
  if (!contract) redirect("/app/contratos?error=notfound");
  if (!canAccessContract(context, contract)) redirect("/app/contratos?error=notfound");
  if (!contract.immutable) redirect(`/app/contratos/${id}?error=sin_firma`);

  const [seal, report, origin] = await Promise.all([
    getSeal(tenant.id, contract.id),
    verifyEvidence(tenant, contract),
    getAppOrigin(),
  ]);

  return (
    <div>
      <div className="no-print row-between" style={{ marginBottom: 16 }}>
        <div>
          <p className="eyebrow">Justificante</p>
          <h2 style={{ fontSize: "1.3rem", marginTop: 2 }}>Evidencia de firma del contrato</h2>
          <p className="tiny muted">
            Guárdalo en PDF y archívalo junto al contrato. El código {seal ?? "—"} permite comprobarlo en{" "}
            <Link href={`/verificar/${seal ?? ""}`} target="_blank" className="link">
              la página de verificación
            </Link>
            .
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link href={`/app/contratos/${contract.id}`} className="btn btn-ghost btn-sm">
            Volver al contrato
          </Link>
          <PrintButton />
        </div>
      </div>

      <div className="doc-wrap">
        <SignatureReceipt
          tenant={tenant}
          contract={contract}
          type={getContractType(contract.type)}
          report={report}
          seal={seal}
          origin={origin}
          issuedAt={new Date().toISOString()}
        />
      </div>
    </div>
  );
}

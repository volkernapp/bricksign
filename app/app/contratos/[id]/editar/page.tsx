import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ContractWizard } from "@/components/contract-wizard";
import { Notice, PageHeader } from "@/components/ui";
import { canAccessContract } from "@/lib/access";
import { requireTenantContext } from "@/lib/auth";
import { editBlockedReason, getContractType } from "@/lib/contracts";
import { tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export default async function EditContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireTenantContext();
  const { tenant, plan } = context;
  const db = tenantDb(tenant);
  const contract = await db.get(id);
  if (!contract) notFound();
  if (!canAccessContract(context, contract)) notFound();
  const blocked = editBlockedReason(contract, (await db.listSignatures(contract.id)).length > 0);
  if (blocked) redirect(`/app/contratos/${id}?aviso=${encodeURIComponent(blocked)}`);
  const type = getContractType(contract.type);
  if (!type) notFound();
  const values = JSON.parse(contract.data) as Record<string, string>;

  return (
    <>
      <PageHeader
        eyebrow={`Borrador · ${contract.id.slice(0, 8).toUpperCase()}`}
        title="Editar contrato"
        description="Corrige los datos y guarda. El documento y su huella se recalculan automáticamente."
        action={
          <Link href={`/app/contratos/${id}`} className="btn btn-ghost btn-sm">
            Volver al contrato
          </Link>
        }
      />
      <div style={{ marginBottom: 16 }}>
        <Notice tone="info">
          Mientras no haya una solicitud de firma enviada puedes modificarlo. Después, el contenido queda
          bloqueado: el firmante ya tiene un enlace con su código para un texto concreto.
        </Notice>
      </div>
      <ContractWizard
        typeDef={type}
        initialValues={values}
        mode="edit"
        contractId={contract.id}
        canSign={Boolean(plan.qualified_signature)}
      />
    </>
  );
}

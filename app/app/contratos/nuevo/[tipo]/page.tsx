import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ContractWizard } from "@/components/contract-wizard";
import { PageHeader } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { getContractType } from "@/lib/contracts";
import { planAllowedTypes } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function NewContractWizardPage({
  params,
}: {
  params: Promise<{ tipo: string }>;
}) {
  const { tipo } = await params;
  const type = getContractType(tipo);
  if (!type) notFound();
  const { plan } = await requireTenantContext();
  if (!planAllowedTypes(plan).includes(type.id)) redirect("/app/plan?limit=modelo");

  return (
    <>
      <PageHeader
        eyebrow="Nuevo contrato"
        title={type.label}
        description="Rellena el formulario guiado. Los campos obligatorios están marcados; puedes guardar el borrador y continuar después."
        action={
          <Link href="/app/contratos/nuevo" className="btn btn-ghost btn-sm">
            Cambiar modelo
          </Link>
        }
      />
      <ContractWizard typeDef={type} canSign={Boolean(plan.qualified_signature)} />
    </>
  );
}

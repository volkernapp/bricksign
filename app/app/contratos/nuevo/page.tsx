import Link from "next/link";

import { PageHeader, PlanBadge, Notice } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { CONTRACT_TYPES } from "@/lib/contracts";
import { planAllowedTypes } from "@/lib/plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nuevo contrato" };

export default async function NewContractPage() {
  const { plan } = await requireTenantContext();
  const allowed = planAllowedTypes(plan);

  return (
    <>
      <PageHeader
        eyebrow="Paso 1 · Modelo"
        title="¿Qué contrato vas a firmar?"
        description="Cada modelo tiene su propio formulario guiado y sus cláusulas. Elige el que corresponda al caso concreto."
        action={<PlanBadge plan={plan.id} />}
      />

      {allowed.length < CONTRACT_TYPES.length ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info" title={`Tu plan ${plan.name} incluye ${allowed.length} de ${CONTRACT_TYPES.length} modelos`}>
            Los contratos de habitación, arras y encargo de venta, junto con la firma electrónica, están
            incluidos en Premium y Agencia.{" "}
            <Link href="/app/plan" className="link">Ver planes</Link>
          </Notice>
        </div>
      ) : null}

      <div className="grid-2">
        {CONTRACT_TYPES.map((type) => {
          const enabled = allowed.includes(type.id);
          return (
            <div key={type.id} className={`type-card${enabled ? "" : " disabled"}`}>
              <div className="row-between">
                <span className="badge badge-teal">{type.badge}</span>
                <span className="tiny muted">{type.sections.length} pasos</span>
              </div>
              <h3 style={{ fontSize: "1.15rem" }}>{type.label}</h3>
              <p className="small muted">{type.description}</p>
              <ul className="tiny muted" style={{ paddingLeft: 16, margin: "4px 0 0" }}>
                {type.legalBasis.slice(0, 2).map((basis) => (
                  <li key={basis} style={{ marginBottom: 2 }}>{basis}</li>
                ))}
              </ul>
              <div className="row" style={{ marginTop: "auto", paddingTop: 10 }}>
                {enabled ? (
                  <Link href={`/app/contratos/nuevo/${type.id}`} className="btn btn-accent btn-sm">
                    Empezar
                  </Link>
                ) : (
                  <Link href="/app/plan" className="btn btn-ghost btn-sm">
                    Mejorar a Premium
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="tiny muted" style={{ marginTop: 18, maxWidth: 720 }}>
        BrickSign no presta asesoramiento jurídico individualizado. Los modelos se basan en la normativa
        estatal consolidada publicada en el BOE; en casos con normativa autonómica específica o dudas sobre la
        operación, revisa el borrador con un profesional antes de firmar.
      </p>
    </>
  );
}

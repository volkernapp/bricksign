import Link from "next/link";

import { PublicShell } from "@/components/public-shell";
import { Badge, Notice, formatDateTime } from "@/components/ui";
import { getContractType } from "@/lib/contracts";
import { sealByCode, verifyEvidence } from "@/lib/signature-engine";
import { getTenant, tenantDb } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `Verificación ${code.trim().toUpperCase()}` };
}

export default async function VerificarPage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.trim().toUpperCase();
  const seal = await sealByCode(code);
  const tenant = seal ? await getTenant(seal.tenantId) : null;
  const contract = seal && tenant ? await tenantDb(tenant).get(seal.contractId) : null;

  if (!seal || !tenant || !contract) {
    return (
      <PublicShell>
        <Notice tone="danger" title="Código no encontrado">
          No existe ningún contrato con el código <strong>{code}</strong>. Comprueba que lo has copiado
          correctamente.
        </Notice>
        <p className="small center" style={{ marginTop: 16 }}>
          <Link href="/verificar" className="link">Probar con otro código</Link>
        </p>
      </PublicShell>
    );
  }

  const report = await verifyEvidence(tenant, contract);
  const type = getContractType(contract.type);

  return (
    <PublicShell>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div>
            <p className="eyebrow">Verificación pública</p>
            <h1 style={{ fontSize: "1.5rem", marginTop: 4 }}>
              {report.ok ? "Documento íntegro y firmado" : "No se ha podido validar"}
            </h1>
          </div>
          <Badge tone={report.ok ? "ok" : "danger"}>{report.ok ? "Válido" : "Revisar"}</Badge>
        </div>
        <div className="stack-sm">
          <div className="row-between">
            <span className="tiny muted">Código</span>
            <span className="small mono">{code}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Contrato</span>
            <span className="small">{contract.title}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Emisor</span>
            <span className="small">{tenant.name}</span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Modelo</span>
            <span className="small">
              {contract.source === "pdf" ? "Documento PDF" : type?.label ?? contract.type}
            </span>
          </div>
          <div className="row-between">
            <span className="tiny muted">Huella del documento</span>
            <code className="integration-key" style={{ maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis" }}>
              {report.docHash}
            </code>
          </div>
          <div className="row-between">
            <span className="tiny muted">Sellado</span>
            <span className="small">{formatDateTime(seal.createdAt)}</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <p className="card-title" style={{ marginBottom: 10 }}>Comprobaciones criptográficas</p>
        <div className="stack-sm">
          {report.checks.map((check, index) => (
            <div key={`${check.label}-${index}`} className="row-between">
              <span className="small">
                {check.ok ? "✓" : "✕"} {check.label}
              </span>
              <span className="tiny muted">{check.detail}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <p className="card-title" style={{ marginBottom: 10 }}>Firmantes</p>
        <div className="stack-sm">
          {report.signatures.map((signature, index) => (
            <div key={`${signature.email}-${index}`} style={{ borderBottom: "1px solid #f0ebe1", paddingBottom: 8 }}>
              <div className="row-between">
                <span className="small strong">{signature.name}</span>
                <Badge tone={signature.valid ? "ok" : "danger"}>
                  {signature.valid ? "Firma válida" : "No válida"}
                </Badge>
              </div>
              <p className="tiny muted">
                {signature.email} · {formatDateTime(signature.signedAt)} · clave {signature.kid ?? "—"}
              </p>
              <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 4, alignItems: "center" }}>
                <Badge tone={signature.timestamp.valid ? "ok" : "warn"}>
                  {signature.timestamp.valid ? "Sello de tiempo válido" : "Sin sello"}
                </Badge>
                {signature.timestamp.valid ? (
                  <span className="tiny muted">
                    {signature.timestamp.tsa} · {formatDateTime(signature.timestamp.time)} · política{" "}
                    <span className="mono">{signature.timestamp.policy || "—"}</span>
                    {signature.timestamp.chainValid ? " · cadena FNMT" : ""}
                  </span>
                ) : signature.timestamp.error ? (
                  <span className="tiny muted">{signature.timestamp.error}</span>
                ) : null}
              </div>
            </div>
          ))}
          {report.signatures.length === 0 ? (
            <p className="small muted">Este contrato no tiene firmas registradas.</p>
          ) : null}
        </div>
      </div>

      <p className="tiny muted center" style={{ marginTop: 18 }}>
        <Link href="/verificar" className="link">Verificar otro documento</Link> · BrickSign
      </p>
    </PublicShell>
  );
}

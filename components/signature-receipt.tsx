import type { ContractTypeDef } from "@/lib/contracts";
import type { EvidenceReport } from "@/lib/signature-engine";
import type { ContractRow } from "@/lib/tenant-db";
import type { TenantRow } from "@/lib/tenants";

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  }).format(new Date(value));
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "34% 1fr",
        gap: 10,
        padding: "5px 0",
        borderBottom: "1px solid #f0ebe1",
      }}
    >
      <span style={{ fontSize: "8.4pt", letterSpacing: "0.06em", textTransform: "uppercase", color: "#6b7d85" }}>
        {label}
      </span>
      <span style={{ fontSize: "9.6pt", wordBreak: "break-word" }}>{children}</span>
    </div>
  );
}

/**
 * Printable signature receipt ("justificante"). Pure presentation: the page
 * loads the contract, the seal and the verification report and passes them in.
 */
export function SignatureReceipt({
  tenant,
  contract,
  type,
  report,
  seal,
  origin,
  issuedAt,
}: {
  tenant: TenantRow;
  contract: ContractRow;
  type: ContractTypeDef | null;
  report: EvidenceReport;
  seal: string | null;
  origin: string;
  issuedAt: string;
}) {
  const verifyUrl = `${origin}/verificar/${seal ?? ""}`;
  // Firmas sin sello que además explican por qué: el motivo se imprime una sola vez.
  const unstamped = report.signatures.filter(
    (signature) => !signature.timestamp.valid && signature.timestamp.error,
  );

  return (
    <article className="doc">
      <div className="doc-head">
        <div>
          <strong style={{ fontSize: "12pt", letterSpacing: "0.04em" }}>BrickSign</strong>
          <p style={{ margin: "4px 0 0", fontSize: "9pt", color: "#55696f" }}>
            Justificante de firma electrónica
          </p>
        </div>
        <div style={{ textAlign: "right" }}>
          <p style={{ margin: 0, fontSize: "8pt", letterSpacing: "0.1em", textTransform: "uppercase", color: "#6b7d85" }}>
            Código de verificación
          </p>
          <strong style={{ fontSize: "14pt", letterSpacing: "0.08em" }}>{seal ?? "—"}</strong>
          <p style={{ margin: "2px 0 0", fontSize: "8.4pt", color: "#55696f" }}>{formatDate(issuedAt)}</p>
        </div>
      </div>

      <p style={{ fontSize: "9.4pt", color: "#3d4f56" }}>
        Este justificante acredita que el contrato identificado a continuación fue firmado electrónicamente por
        las partes que figuran en él, con firma electrónica avanzada generada por BrickSign (art. 26 del
        Reglamento (UE) 910/2014, eIDAS) y evidencia criptográfica verificable.
      </p>

      <h3>Emisor</h3>
      <Row label="Espacio de trabajo">{tenant.legal_name ?? tenant.name}</Row>
      {tenant.cif ? <Row label="CIF / NIF">{tenant.cif}</Row> : null}
      {tenant.email ? <Row label="Email">{tenant.email}</Row> : null}
      {tenant.address ? <Row label="Domicilio">{tenant.address}</Row> : null}

      <h3>Documento</h3>
      <Row label="Título">{contract.title}</Row>
      <Row label="Modelo">
        {contract.source === "pdf" ? "Documento PDF" : type?.label ?? contract.type}
      </Row>
      {contract.source === "pdf" ? (
        <Row label="Fichero">{contract.file_name ?? "documento.pdf"}</Row>
      ) : null}
      <Row label="Referencia">{contract.id.slice(0, 8).toUpperCase()}</Row>
      <Row label="Creado">{formatDate(contract.created_at)}</Row>
      <Row label="Firmado">{formatDate(contract.signed_at)}</Row>
      <Row label="Huella SHA-256">
        <span style={{ fontFamily: "ui-monospace, monospace", fontSize: "8.6pt", wordBreak: "break-all" }}>
          {report.docHash}
        </span>
      </Row>

      <h3>Partes firmantes</h3>
      {report.signatures.length ? (
        <table className="table" style={{ fontSize: "8.8pt" }}>
          <thead>
            <tr>
              <th>Parte</th>
              <th>NIF / NIE</th>
              <th>Email</th>
              <th>Firmado</th>
              <th>Clave</th>
            </tr>
          </thead>
          <tbody>
            {report.signatures.map((signature, index) => (
              <tr key={`${signature.email}-${index}`}>
                <td>
                  <strong>{signature.name}</strong>
                  <br />
                  <span style={{ fontSize: "8pt", color: "#6b7d85" }}>{signature.role}</span>
                </td>
                <td>{signature.doc ?? "—"}</td>
                <td style={{ wordBreak: "break-all" }}>{signature.email}</td>
                <td>{formatDate(signature.signedAt)}</td>
                <td style={{ fontFamily: "ui-monospace, monospace", fontSize: "8pt" }}>{signature.kid ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Sin firmas registradas.</p>
      )}

      <h3>Sellos de tiempo</h3>
      {report.signatures.length ? (
        <table className="table" style={{ fontSize: "8.8pt" }}>
          <thead>
            <tr>
              <th>Parte</th>
              <th>TSA</th>
              <th>Hora del sello</th>
              <th>Política</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {report.signatures.map((signature, index) => (
              <tr key={`tsa-${signature.email}-${index}`}>
                <td>{signature.name}</td>
                <td>{signature.timestamp.tsa ?? "—"}</td>
                <td>{formatDate(signature.timestamp.time)}</td>
                <td
                  style={{
                    fontFamily: "ui-monospace, monospace",
                    fontSize: "7.8pt",
                    wordBreak: "break-all",
                  }}
                >
                  {signature.timestamp.policy ?? "—"}
                </td>
                <td>
                  {signature.timestamp.valid
                    ? signature.timestamp.chainValid
                      ? "Válido · cadena FNMT"
                      : "Válido"
                    : "Sin sello"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Sin firmas registradas.</p>
      )}
      {unstamped.length ? (
        <p style={{ fontSize: "8.4pt", color: "#55696f" }}>
          {`Sin sello: ${unstamped
            .map((signature) => `${signature.name} (${signature.timestamp.error})`)
            .join(" · ")}.`}
        </p>
      ) : null}

      <h3>Claves y evidencia</h3>
      <Row label="Algoritmo">ES256 · ECDSA curva P-256 con SHA-256</Row>
      <Row label="Claves de firma">
        <span style={{ fontSize: "8.6pt" }}>
          Una clave por plataforma y firma. Su identificador es el hash de la clave pública que figura en cada
          evidencia; la clave privada reside en un secreto de la plataforma y nunca se almacena con el
          contrato.
        </span>
      </Row>
      <Row label="Comprobaciones">
        <span style={{ fontSize: "8.8pt" }}>
          {report.checks.map((check) => `${check.ok ? "✓" : "✕"} ${check.label}`).join(" · ")}
        </span>
      </Row>
      <Row label="Resultado">
        <strong>{report.ok ? "Evidencia válida" : "Evidencia no válida"}</strong> · recalculada al emitir este
        justificante
      </Row>

      <h3>Claves públicas y registro encadenado</h3>
      <div style={{ fontSize: "8.2pt", fontFamily: "ui-monospace, monospace", wordBreak: "break-all" }}>
        {report.signatures.map((signature, index) => (
          <div key={`key-${signature.email}-${index}`} style={{ marginBottom: 8 }}>
            <div>
              <strong>{signature.name}</strong> · {signature.kid ?? "—"}
            </div>
            <div style={{ color: "#3d4f56" }}>
              x: {signature.publicJwk?.x ?? "—"}
              <br />
              y: {signature.publicJwk?.y ?? "—"}
            </div>
            <div style={{ color: "#6b7d85" }}>registro: {signature.ledgerHash ?? "—"}</div>
          </div>
        ))}
      </div>

      <h3>Comprobación</h3>
      <p style={{ fontSize: "9.2pt" }}>
        Cualquiera puede verificar este contrato en <strong>{verifyUrl}</strong> introduciendo el código{" "}
        <strong>{seal ?? "—"}</strong>. La comprobación recalcula la huella SHA-256 del documento y valida cada
        firma con su clave pública. No es necesario ningún dato personal para verificarlo.
      </p>
      <p style={{ fontSize: "8.6pt", color: "#55696f" }}>
        El justificante acompaña al contrato, no lo sustituye. Cualquier cambio posterior en el contenido del
        documento invalidaría la huella y la verificación pública lo indicaría. Documento generado
        automáticamente por BrickSign el {formatDate(issuedAt)} (hora peninsular española).
      </p>
    </article>
  );
}

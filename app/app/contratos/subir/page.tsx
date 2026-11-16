import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Card, Notice, PageHeader } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { MAX_UPLOAD_BYTES } from "@/lib/documents";

import { uploadContractAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Subir un PDF" };

const ROLES = [
  ["firmante", "Firmante"],
  ["arrendador", "Arrendador / vendedor"],
  ["arrendatario", "Arrendatario / comprador"],
  ["avalista", "Avalista"],
  ["testigo", "Testigo"],
];

export default async function UploadContractPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { plan } = await requireTenantContext();
  const params = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow="Expediente"
        title="Subir un PDF"
        description="Firma un documento que ya tienes: contrato de un banco, una notaría, una promotora o tu propio modelo. Se guarda tal cual y su huella SHA-256 identifica el fichero exacto que se firma."
        action={
          <Link href="/app/contratos/nuevo" className="btn btn-ghost btn-sm">
            Usar una plantilla
          </Link>
        }
      />

      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{params.error}</Notice>
        </div>
      ) : null}

      {!plan.qualified_signature ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn" title="Firma no incluida en tu plan">
            Puedes subir el PDF y descargarlo, pero para enviarlo a firma electrónica necesitas Premium o
            Agencia.
          </Notice>
        </div>
      ) : null}

      <form action={uploadContractAction} className="stack">
        <Card title="Documento" description="Solo PDF, hasta 10 MB. No se modifica el contenido ni se añaden marcas.">
          <div className="stack-sm">
            <div className="field">
              <label className="label" htmlFor="file">Archivo PDF *</label>
              <input
                id="file"
                name="file"
                type="file"
                className="input"
                accept="application/pdf,.pdf"
                required
              />
              <p className="hint">Máximo {Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="title">Título del expediente</label>
              <input
                id="title"
                name="title"
                className="input"
                placeholder="Contrato de arras · Calle Mayor 14"
                maxLength={120}
              />
              <p className="hint">Si lo dejas vacío se usa el nombre del archivo.</p>
            </div>
          </div>
        </Card>

        <Card
          title="Firmantes"
          description="Cada persona recibe su propio enlace y su código de un solo uso en su email. Firman en el orden en que los añadas; avalista y testigo firman al final. Puedes añadir hasta tres ahora y completar después."
        >
          <div className="stack">
            {[1, 2, 3].map((index) => (
              <div key={index} className="stack-sm" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
                <p className="tiny muted">Firmante {index}{index === 1 ? " (obligatorio)" : " (opcional)"}</p>
                <div className="form-grid">
                  <div className="field">
                    <label className="label" htmlFor={`signer_name_${index}`}>Nombre</label>
                    <input id={`signer_name_${index}`} name={`signer_name_${index}`} className="input" required={index === 1} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`signer_email_${index}`}>Email</label>
                    <input
                      id={`signer_email_${index}`}
                      name={`signer_email_${index}`}
                      type="email"
                      className="input"
                      required={index === 1}
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`signer_nif_${index}`}>NIF / NIE</label>
                    <input id={`signer_nif_${index}`} name={`signer_nif_${index}`} className="input" />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor={`signer_role_${index}`}>Papel</label>
                    <select id={`signer_role_${index}`} name={`signer_role_${index}`} className="input" defaultValue="firmante">
                      {ROLES.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="row-between">
          <p className="tiny muted">
            El PDF se almacena cifrado en reposo por la infraestructura y solo lo ven tu equipo y los firmantes
            con su enlace.
          </p>
          <SubmitButton pendingLabel="Subiendo…">Subir y preparar firma</SubmitButton>
        </div>
      </form>
    </>
  );
}

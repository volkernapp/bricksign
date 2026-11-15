import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import { encryptionKeySource } from "@/lib/integrations";

import { updateTenantProfileAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ajustes" };

export default async function AjustesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { tenant, plan } = await requireTenantContext();
  const keySource = await encryptionKeySource();

  return (
    <>
      <PageHeader
        eyebrow="Cuenta"
        title="Ajustes y marca"
        description="Estos datos aparecen en la cabecera de todos tus contratos y en los emails enviados a las partes."
        action={<Badge tone="ok">Aislamiento propio</Badge>}
      />

      {params.ok ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Datos guardados. Los contratos nuevos usarán esta información.</Notice>
        </div>
      ) : null}
      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">
            {params.error === "nombre" ? "El nombre del espacio es obligatorio." : "No se pudo guardar: tu rol no permite editar la configuración."}
          </Notice>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <Card title="Datos del espacio y de la marca">
          <form action={updateTenantProfileAction} className="stack">
            <div className="form-grid">
              <div className="field field-span-2">
                <label className="label" htmlFor="name">Nombre comercial *</label>
                <input id="name" name="name" className="input" defaultValue={tenant.name} required />
              </div>
              <div className="field">
                <label className="label" htmlFor="legal_name">Razón social</label>
                <input id="legal_name" name="legal_name" className="input" defaultValue={tenant.legal_name ?? ""} />
              </div>
              <div className="field">
                <label className="label" htmlFor="cif">CIF / NIF</label>
                <input id="cif" name="cif" className="input" defaultValue={tenant.cif ?? ""} />
              </div>
              <div className="field">
                <label className="label" htmlFor="email">Email de contacto</label>
                <input id="email" name="email" type="email" className="input" defaultValue={tenant.email ?? ""} />
              </div>
              <div className="field">
                <label className="label" htmlFor="phone">Teléfono</label>
                <input id="phone" name="phone" className="input" defaultValue={tenant.phone ?? ""} />
              </div>
              <div className="field field-span-2">
                <label className="label" htmlFor="address">Dirección</label>
                <input id="address" name="address" className="input" defaultValue={tenant.address ?? ""} />
              </div>
              <div className="field">
                <label className="label" htmlFor="logo_text">Marca en el documento</label>
                <input id="logo_text" name="logo_text" className="input" defaultValue={tenant.logo_text ?? tenant.name} />
                <p className="hint">Sólo si tu plan incluye contratos con tu marca.</p>
              </div>
              <div className="field">
                <label className="label" htmlFor="brand_color">Color principal (emails)</label>
                <input id="brand_color" name="brand_color" type="color" className="input" style={{ height: 42, padding: 4 }} defaultValue={tenant.brand_color} />
              </div>
              <div className="field">
                <label className="label" htmlFor="brand_accent">Color de acento</label>
                <input id="brand_accent" name="brand_accent" type="color" className="input" style={{ height: 42, padding: 4 }} defaultValue={tenant.brand_accent} />
              </div>
            </div>
            <div className="row-between">
              <p className="tiny muted">Las modificaciones afectan a los contratos generados a partir de ahora.</p>
              <SubmitButton className="btn btn-accent" pendingLabel="Guardando…">Guardar cambios</SubmitButton>
            </div>
          </form>
        </Card>

        <div className="stack">
          <Card title="Seguridad y aislamiento">
            <div className="stack-sm">
              <div className="row-between">
                <span className="small muted">Almacenamiento de contratos</span>
                <span className="small strong">Almacenamiento propio de la cuenta</span>
              </div>
              <div className="row-between">
                <span className="small muted">Plan</span>
                <span className="small strong">{plan.name}</span>
              </div>
              <div className="row-between">
                <span className="small muted">Cifrado de credenciales</span>
                <span className="small">{keySource === "env" ? "AES-GCM (clave de entorno)" : "AES-GCM (clave local)"}</span>
              </div>
              <div className="row-between">
                <span className="small muted">Auditoría</span>
                <span className="small">Hash encadenado</span>
              </div>
            </div>
            <hr className="divider" />
            <p className="tiny muted">
              Los contratos firmados no admiten modificación ni borrado. La auditoría del espacio puede
              descargarse en CSV:{" "}
              <a href="/api/auditoria" className="link">descargar auditoría</a>.
            </p>
          </Card>

          <Card title="Cumplimiento">
            <ul className="price-list">
              <li>Anexo RGPD incluido en cada contrato generado</li>
              <li>Datos minimizados: sólo lo necesario para el contrato</li>
              <li>Sin cookies de seguimiento ni publicidad</li>
              <li>Acceso por usuario con roles y registro de acciones</li>
            </ul>
            <p className="tiny muted" style={{ marginTop: 10 }}>
              <Link href="/legal/privacidad" target="_blank" rel="noopener noreferrer" className="link">Política de privacidad</Link>
              {" · "}
              <Link href="/legal/terminos" target="_blank" rel="noopener noreferrer" className="link">Términos de uso</Link>
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}

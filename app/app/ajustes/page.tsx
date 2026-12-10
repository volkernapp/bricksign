import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { getAccount, MIN_PASSWORD } from "@/lib/accounts";
import { requireTenantContext } from "@/lib/auth";
import { encryptionKeySource } from "@/lib/integrations";
import { listRetentionLog, RETENTION_TYPES, retentionPolicies } from "@/lib/retention";

import { changePasswordAction, runRetentionAction, saveRetentionAction, updateTenantProfileAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ajustes" };

const ERRORS: Record<string, string> = {
  permiso: "No se pudo guardar: tu rol no permite editar la configuración.",
  nombre: "El nombre del espacio es obligatorio.",
  actual: "La contraseña actual no es correcta.",
  coincide: "Las dos contraseñas no coinciden.",
  password: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`,
};

export default async function AjustesPage({
  searchParams,
}: {
  searchParams: Promise<{
    ok?: string;
    error?: string;
    borrados?: string;
    conservados?: string;
    simulado?: string;
  }>;
}) {
  const params = await searchParams;
  const { tenant, plan, user } = await requireTenantContext();
  const account = await getAccount(user.sub);
  const hasPassword = Boolean(account?.password_hash);
  const keySource = await encryptionKeySource();
  const policies = await retentionPolicies(tenant.id);
  const retentionLog = await listRetentionLog(tenant.id, 10);

  return (
    <>
      <PageHeader
        eyebrow="Cuenta"
        title="Ajustes y marca"
        description="Estos datos aparecen en la cabecera de todos tus contratos y en los emails enviados a las partes."
        action={<Badge tone="ok">Aislamiento propio</Badge>}
      />

      {params.ok === "contrasena" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">
            Contraseña actualizada. Hemos cerrado la sesión en los demás dispositivos; en este sigues dentro.
          </Notice>
        </div>
      ) : params.ok === "retencion_ejecutada" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">
            {params.simulado === "1" ? "Simulación completada" : "Retención ejecutada"}: {params.borrados ?? 0}{" "}
            expediente(s) borrado(s), {params.conservados ?? 0} conservado(s). El borrado queda registrado.
          </Notice>
        </div>
      ) : params.ok === "retencion" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Política de conservación guardada.</Notice>
        </div>
      ) : params.ok ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Datos guardados. Los contratos nuevos usarán esta información.</Notice>
        </div>
      ) : null}
      {params.error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">{ERRORS[params.error] ?? "No se pudo completar la operación."}</Notice>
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

          <Card title="Contraseña" description="Cambia la contraseña con la que entras a tu cuenta.">
            {hasPassword ? (
              <form action={changePasswordAction} className="stack-sm">
                <div className="field">
                  <label className="label" htmlFor="current">Contraseña actual</label>
                  <input id="current" name="current" className="input" type="password" required autoComplete="current-password" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="password">Contraseña nueva</label>
                  <input
                    id="password"
                    name="password"
                    className="input"
                    type="password"
                    required
                    minLength={MIN_PASSWORD}
                    autoComplete="new-password"
                  />
                  <p className="hint">Al menos {MIN_PASSWORD} caracteres.</p>
                </div>
                <div className="field">
                  <label className="label" htmlFor="password2">Repite la contraseña</label>
                  <input id="password2" name="password2" className="input" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
                </div>
                <SubmitButton className="btn btn-accent btn-block" pendingLabel="Guardando…">
                  Cambiar contraseña
                </SubmitButton>
              </form>
            ) : (
              <p className="small muted">
                Tu cuenta se gestiona con Freebuff. Para añadir o restablecer una contraseña usa{" "}
                <Link href="/recuperar" className="link">recuperar contraseña</Link>.
              </p>
            )}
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

          <Card
            title="Conservación de documentos"
            description="Años que se guarda cada tipo de expediente. Al cumplirse se borran documento, firmas y enlaces, y queda constancia de lo borrado."
          >
            <form action={saveRetentionAction} className="stack-sm">
              {RETENTION_TYPES.map((type) => (
                <div key={type.id} className="row-between">
                  <label className="small" htmlFor={`years_${type.id}`}>{type.label}</label>
                  <input
                    id={`years_${type.id}`}
                    name={`years_${type.id}`}
                    type="number"
                    min={1}
                    max={30}
                    defaultValue={policies[type.id]}
                    className="input"
                    style={{ width: 90 }}
                  />
                </div>
              ))}
              <SubmitButton className="btn btn-ghost btn-block" pendingLabel="Guardando…">
                Guardar política
              </SubmitButton>
            </form>
            <hr className="divider" />
            <form action={runRetentionAction} className="stack-sm">
              <label className="checkbox-row">
                <input type="checkbox" name="dryRun" />
                <span className="small">Simular sin borrar nada</span>
              </label>
              <SubmitButton className="btn btn-accent btn-block" pendingLabel="Ejecutando…">
                Ejecutar retención ahora
              </SubmitButton>
            </form>
            {retentionLog.length ? (
              <div className="stack-sm" style={{ marginTop: 10 }}>
                <p className="tiny muted">Últimos borrados</p>
                {retentionLog.map((row) => (
                  <p key={row.id} className="tiny muted">
                    {row.deleted_at.slice(0, 10)} · {row.title ?? row.contract_id} · {row.years} años
                  </p>
                ))}
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}

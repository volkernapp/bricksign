import { PlatformKeyForm } from "@/components/platform-key-form";
import { Badge, Card, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getAppOrigin } from "@/lib/env";
import {
  listPlatformKeys,
  MAX_ACTIVE_PLATFORM_KEYS,
  PLATFORM_KEY_PREFIX,
} from "@/lib/platform-keys";

import { revokePlatformKeyAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Claves de plataforma" };

export default async function ClavesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireSuperadmin();
  const params = await searchParams;
  const keys = await listPlatformKeys();
  const active = keys.filter((key) => !key.revoked_at).length;
  const origin = await getAppOrigin();

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Claves de plataforma"
        description="Credencial de un integrador para llamar a /v1 en nombre de cualquier cuenta, sin depender del plan de cada una. Se guarda hasheada y solo se muestra al crearla."
      />

      {params.ok === "revoke" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="ok">Clave revocada. Deja de valer de inmediato.</Notice>
        </div>
      ) : null}
      {params.error === "clave" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="danger">No se indicó la clave que hay que revocar.</Notice>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <Card
          title="Claves"
          description={`Un máximo de ${MAX_ACTIVE_PLATFORM_KEYS} activas, para rotar sin cortar el servicio.`}
          action={<Badge tone={active ? "ok" : "warn"}>{active} activas</Badge>}
        >
          <PlatformKeyForm />

          {keys.length === 0 ? (
            <p className="small muted">
              Todavía no hay claves. Crea la primera y guárdala en el sistema que integra.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Prefijo</th>
                    <th>Último uso</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {keys.map((key) => (
                    <tr key={key.id}>
                      <td>
                        <strong style={{ display: "block" }}>{key.name}</strong>
                        <span className="tiny muted">{formatDateTime(key.created_at)}</span>
                      </td>
                      <td className="mono tiny">{key.prefix}…</td>
                      <td className="tiny muted">
                        {key.last_used_at ? formatDateTime(key.last_used_at) : "nunca"}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {key.revoked_at ? (
                          <Badge tone="danger">Revocada</Badge>
                        ) : (
                          <form action={revokePlatformKeyAction}>
                            <input type="hidden" name="id" value={key.id} />
                            <button type="submit" className="btn btn-quiet btn-sm">
                              Revocar
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Cómo se usa" description="Se envía en la cabecera Authorization de cada llamada a /v1.">
          <pre
            className="mono"
            style={{ margin: 0, fontSize: ".76rem", lineHeight: 1.6, background: "#fbf8f1", border: "1px solid var(--line)", borderRadius: 10, padding: 14, overflowX: "auto" }}
          >
{`curl ${origin}/v1/plans \\
  -H "Authorization: Bearer ${PLATFORM_KEY_PREFIX}…"

curl ${origin}/v1/accounts/{external_id}/entitlements \\
  -H "Authorization: Bearer ${PLATFORM_KEY_PREFIX}…"`}
          </pre>

          <hr className="divider" />

          <p className="label" style={{ marginBottom: 6 }}>Rotación</p>
          <ol className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            <li>Crea la clave nueva; conviven las dos.</li>
            <li>Cambia la clave en el integrador y comprueba que responde 200.</li>
            <li>Revoca la clave anterior.</li>
          </ol>

          <hr className="divider" />

          <p className="small muted">
            Cada llamada queda registrada con la cuenta que toca y la fecha, en la tabla de uso.
            Revocar una clave no borra ese registro.
          </p>
        </Card>
      </div>
    </>
  );
}

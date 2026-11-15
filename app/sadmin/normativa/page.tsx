import Link from "next/link";

import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, Kpi, Notice, PageHeader, formatDateTime } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import {
  listNorms,
  lastRun,
  maybeDailyCheck,
  recentChanges,
  recentRuns,
  normWatchToken,
  type NormChangeRow,
  type NormRow,
  type NormRunRow,
} from "@/lib/norm-watch";

import { runNormCheckAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vigilancia normativa" };

const CHANGE_LABEL: Record<string, string> = {
  derogacion: "Norma no vigente",
  reactivacion: "Norma vigente de nuevo",
  modificacion: "Nueva actualización del texto",
  estado: "Cambio de estado de consolidación",
};

interface RunDetail {
  id: string;
  slug: string;
  result: string;
  error?: string;
}

function parseDetail(detail: string | null): RunDetail[] {
  if (!detail) return [];
  try {
    const parsed = JSON.parse(detail);
    return Array.isArray(parsed) ? (parsed as RunDetail[]) : [];
  } catch {
    return [];
  }
}

function statusTone(status: string): "ok" | "warn" | "danger" | "neutral" {
  if (status === "ok") return "ok";
  if (status === "parcial") return "warn";
  if (status === "error" || status === "interrupted") return "danger";
  return "neutral";
}

function RunSummary({ run }: { run: NormRunRow }) {
  const detail = parseDetail(run.detail);
  const failures = detail.filter((item) => item.result === "error");
  return (
    <div className="stack-sm">
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Badge tone={statusTone(run.status)}>{run.status}</Badge>
        <span className="small muted">
          {run.trigger === "manual" ? "Manual" : "Programada"}
          {run.actor ? ` · ${run.actor}` : ""}
        </span>
      </div>
      <p className="tiny muted">
        Inicio {formatDateTime(run.started_at)}
        {run.finished_at ? ` · fin ${formatDateTime(run.finished_at)}` : ""}
      </p>
      <div className="row" style={{ gap: 16, flexWrap: "wrap" }}>
        <span className="small">Normas comprobadas: <strong>{run.checked}</strong></span>
        <span className="small">Cambios: <strong>{run.changed}</strong></span>
        <span className="small">Errores: <strong>{run.errors}</strong></span>
      </div>
      {failures.length ? (
        <div className="stack-sm" style={{ marginTop: 6 }}>
          {failures.map((failure) => (
            <p key={failure.id} className="tiny" style={{ color: "var(--danger, #a33)" }}>
              {failure.slug || failure.id}: {failure.error ?? "error sin detalle"}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default async function NormativaPage({
  searchParams,
}: {
  searchParams: Promise<{ resultado?: string }>;
}) {
  await requireSuperadmin();
  // Opening the panel can trigger the daily pass if none has run today.
  await maybeDailyCheck();
  const params = await searchParams;
  const norms = await listNorms();
  const run = await lastRun();
  const runs = await recentRuns(8);
  const changes = await recentChanges(20);
  const tokenConfigured = Boolean(await normWatchToken());

  const vigentes = norms.filter((norm) => norm.vigente).length;
  const conError = norms.filter((norm) => norm.ultimo_error).length;
  const sinComprobar = norms.filter((norm) => !norm.ultima_comprobacion).length;

  return (
    <>
      <PageHeader
        eyebrow="Operación"
        title="Vigilancia normativa"
        description="Catálogo de las normas consolidadas del BOE que usan los modelos, con su identificador oficial. Cada comprobación guarda la vigencia, la fecha de actualización del consolidado y los errores de la API."
        action={
          <form action={runNormCheckAction}>
            <SubmitButton pendingLabel="Comprobando BOE…">Comprobar ahora</SubmitButton>
          </form>
        }
      />

      {params.resultado === "en_curso" ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn" title="Ya hay una comprobación en curso">
            Espera a que termine la ejecución anterior; no se lanzan dos pasadas a la vez.
          </Notice>
        </div>
      ) : null}
      {params.resultado ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone={params.resultado === "ok" ? "ok" : params.resultado === "parcial" ? "warn" : "danger"}>
            {params.resultado === "ok"
              ? "Comprobación completada sin errores."
              : params.resultado === "parcial"
                ? "Comprobación completada con errores en algunas normas. Revisa el detalle de la última ejecución."
                : "La comprobación no pudo completarse. Revisa los errores de la última ejecución."}
          </Notice>
        </div>
      ) : null}

      <div className="grid-4" style={{ marginBottom: 18 }}>
        <Kpi label="Normas vigiladas" value={norms.length} hint={`${vigentes} vigentes`} />
        <Kpi
          label="Última ejecución"
          value={run ? (run.finished_at ? formatDateTime(run.finished_at) : "en curso") : "—"}
          hint={run ? `${run.checked} comprobadas · ${run.errors} errores` : "Todavía no se ha ejecutado"}
        />
        <Kpi label="Cambios registrados" value={changes.length} hint="Últimas 20 filas mostradas" />
        <Kpi
          label="Normas con error"
          value={conError}
          hint={sinComprobar ? `${sinComprobar} sin comprobar todavía` : "Todas comprobadas"}
        />
      </div>

      {!tokenConfigured ? (
        <div style={{ marginBottom: 18 }}>
          <Notice tone="warn" title="Planificador externo sin configurar">
            La pasada diaria se lanza sola en la primera visita al panel o a <code>/api/health</code> tras 20 horas
            sin comprobación, y también con «Comprobar ahora». Para un horario fijo, añade el secreto{" "}
            <code>NORM_WATCH_TOKEN</code> en Sites → Secrets y programa una llamada diaria a{" "}
            <code>POST /api/internal/norm-watch</code> con la cabecera{" "}
            <code>Authorization: Bearer &lt;token&gt;</code>.
          </Notice>
        </div>
      ) : (
        <div style={{ marginBottom: 18 }}>
          <Notice tone="ok" title="Planificador externo preparado">
            El secreto está configurado. El planificador puede llamar a{" "}
            <code>POST /api/internal/norm-watch</code> con la cabecera <code>Authorization: Bearer …</code>; si un
            día no llama, la pasada se lanza igualmente al abrir el panel.
          </Notice>
        </div>
      )}

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 18 }}>
        <Card title="Última ejecución">
          {run ? (
            <RunSummary run={run} />
          ) : (
            <p className="small muted">
              Todavía no hay ejecuciones. Usa «Comprobar ahora» para crear la línea base del catálogo.
            </p>
          )}
        </Card>
        <Card title="Historial reciente" description="Las últimas ocho pasadas, de la más nueva a la más antigua.">
          {runs.length ? (
            <div className="stack-sm">
              {runs.map((item) => (
                <div key={item.id} className="row-between" style={{ alignItems: "flex-start", gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <p className="tiny muted">{formatDateTime(item.started_at)}</p>
                    <p className="tiny muted">
                      {item.checked} comprobadas · {item.changed} cambios · {item.errors} errores
                    </p>
                  </div>
                  <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">Sin historial.</p>
          )}
        </Card>
      </div>

      <Card
        title="Catálogo de normas"
        description="Identificador oficial del BOE, estado de vigencia y fecha de actualización del texto consolidado."
        action={
          <Link href="/app/legislacion" className="btn btn-ghost btn-sm">
            Buscar en el BOE ↗
          </Link>
        }
      >
        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Norma</th>
                <th>BOE</th>
                <th>Estado</th>
                <th>Actualizado en BOE</th>
                <th>Última comprobación</th>
                <th>Modelos</th>
              </tr>
            </thead>
            <tbody>
              {norms.map((norm: NormRow) => {
                const plantillas = JSON.parse(norm.plantillas || "[]") as string[];
                return (
                  <tr key={norm.id}>
                    <td style={{ maxWidth: 340 }}>
                      <p className="small strong">{norm.titulo}</p>
                      {norm.ultimo_error ? (
                        <p className="tiny" style={{ color: "var(--danger, #a33)" }}>{norm.ultimo_error}</p>
                      ) : null}
                    </td>
                    <td className="small mono" style={{ whiteSpace: "nowrap" }}>
                      {norm.url_html ? (
                        <a href={norm.url_html} target="_blank" rel="noopener noreferrer" className="link">
                          {norm.id}
                        </a>
                      ) : (
                        norm.id
                      )}
                    </td>
                    <td>
                      <Badge tone={norm.vigente ? "ok" : "danger"}>
                        {norm.vigente ? norm.estado || "Vigente" : "No vigente"}
                      </Badge>
                    </td>
                    <td className="tiny">
                      {norm.fecha_actualizacion ? (
                        <span className="mono">{norm.fecha_actualizacion}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="tiny">
                      {norm.ultima_comprobacion ? formatDateTime(norm.ultima_comprobacion) : "sin comprobar"}
                    </td>
                    <td className="tiny">{plantillas.length ? plantillas.length : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div style={{ marginTop: 18 }}>
        <Card
          title="Cambios detectados"
          description="Solo se registra lo que el BOE declara: vigencia y fecha de actualización. El análisis del texto llegará en la siguiente fase."
        >
          {changes.length ? (
            <div className="stack-sm">
              {changes.map((change: NormChangeRow) => (
                <div key={change.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}>
                  <div className="row-between" style={{ gap: 10 }}>
                    <span className="small strong">{change.norm_titulo ?? change.norm_id}</span>
                    <Badge tone={change.kind === "derogacion" ? "danger" : change.kind === "modificacion" ? "warn" : "neutral"}>
                      {CHANGE_LABEL[change.kind] ?? change.kind}
                    </Badge>
                  </div>
                  <p className="tiny muted" style={{ marginTop: 2 }}>
                    {change.summary}
                    {change.before_value || change.after_value
                      ? ` · ${change.before_value ?? "—"} → ${change.after_value ?? "—"}`
                      : ""}
                  </p>
                  <p className="tiny muted">{formatDateTime(change.created_at)}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">
              Sin cambios registrados. La primera pasada solo guarda la línea base; los cambios se detectan a partir
              de la segunda.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}

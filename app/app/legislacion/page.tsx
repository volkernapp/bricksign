import Link from "next/link";

import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { requireTenantContext } from "@/lib/auth";
import {
  CURATED_QUERIES,
  normMetadata,
  normText,
  searchLegislation,
  type BoeNorm,
} from "@/lib/boe";

export const dynamic = "force-dynamic";
export const metadata = { title: "Legislación BOE" };

export default async function LegislacionPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string }>;
}) {
  await requireTenantContext();
  const params = await searchParams;
  const query = (params.q ?? "").trim();

  let results: BoeNorm[] = [];
  let error: string | null = null;
  try {
    results = await searchLegislation(query, 20);
  } catch {
    error = "No se pudo consultar la API del BOE en este momento. Puedes abrir la fuente oficial en boe.es.";
  }

  let detail: { norm: BoeNorm | null; text: string } | null = null;
  if (params.id) {
    try {
      const [norm, text] = await Promise.all([
        normMetadata(params.id),
        normText(params.id, 40_000),
      ]);
      detail = { norm, text };
    } catch {
      detail = null;
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Datos abiertos · BOE"
        title="Legislación consolidada"
        description="Consulta directa a la API oficial de legislación consolidada del Boletín Oficial del Estado: normativa estatal y autonómica, con su estado de vigencia y el texto vigente."
        action={
          <a href="https://www.boe.es/datosabiertos/api/api.php" target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            Documentación API ↗
          </a>
        }
      />

      <form method="get" className="row" style={{ gap: 8, marginBottom: 16 }}>
        <input
          name="q"
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          defaultValue={query}
          placeholder="Buscar por título o materia: arrendamientos urbanos, propiedad horizontal, arras…"
          aria-label="Buscar normativa"
        />
        <button type="submit" className="btn btn-accent">Buscar</button>
      </form>

      <div className="row" style={{ gap: 8, marginBottom: 20 }}>
        {CURATED_QUERIES.map((item) => (
          <Link
            key={item.query}
            href={`/app/legislacion?q=${encodeURIComponent(item.query)}`}
            className={`btn btn-sm ${query === item.query ? "btn-teal" : "btn-ghost"}`}
            title={item.note}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {error ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="warn">{error}</Notice>
        </div>
      ) : null}

      {detail?.norm ? (
        <Card
          title={detail.norm.titulo}
          description={`${detail.norm.rango} · ${detail.norm.departamento} · publicada el ${detail.norm.fecha_publicacion_label}`}
          action={
            <div className="row" style={{ gap: 8 }}>
              <Badge tone={detail.norm.vigente ? "ok" : "danger"}>
                {detail.norm.vigente ? "Vigente" : "Vigencia agotada"}
              </Badge>
              <a href={detail.norm.url_html} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                Texto oficial ↗
              </a>
              <Link href="/app/legislacion" className="btn btn-quiet btn-sm">Cerrar</Link>
            </div>
          }
        >
          <div className="row" style={{ gap: 8, marginBottom: 12 }}>
            <span className="badge">{detail.norm.id}</span>
            <span className="badge">{detail.norm.ambito}</span>
            <span className="badge">{detail.norm.estado}</span>
          </div>
          {detail.text ? (
            <div
              style={{
                maxHeight: 460,
                overflow: "auto",
                whiteSpace: "pre-wrap",
                fontSize: ".86rem",
                lineHeight: 1.6,
                background: "#fbf8f1",
                border: "1px solid var(--line)",
                borderRadius: 10,
                padding: 16,
              }}
            >
              {detail.text}
            </div>
          ) : (
            <p className="small muted">
              El texto consolidado no está disponible en este momento. Ábrelo en la web oficial del BOE.
            </p>
          )}
        </Card>
      ) : null}

      <div style={{ marginTop: detail ? 18 : 0 }}>
        {results.length === 0 && !error ? (
          <Card>
            <p className="small muted">
              {query ? "No se han encontrado normas para esta búsqueda." : "Escribe una búsqueda o elige una de las normas más usadas."}
            </p>
          </Card>
        ) : (
          <div className="stack-sm">
            {results.map((norm) => (
              <div key={norm.id} className="card card-flat" style={{ padding: 16 }}>
                <div className="row-between" style={{ alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0 }}>
                    <p className="small strong">{norm.titulo}</p>
                    <p className="tiny muted">
                      {norm.rango} · {norm.departamento} · {norm.ambito} · {norm.fecha_publicacion_label}
                    </p>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <Badge tone={norm.vigente ? "ok" : "danger"}>{norm.estado || (norm.vigente ? "Vigente" : "Agotada")}</Badge>
                    <Link href={`/app/legislacion?id=${norm.id}`} className="btn btn-ghost btn-sm">Ver</Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="tiny muted" style={{ marginTop: 16 }}>
        Fuente: Agencia Estatal Boletín Oficial del Estado, API de legislación consolidada. La información se
        muestra sin alteración. Para uso profesional, contrasta siempre el texto consolidado oficial.
      </p>
    </>
  );
}

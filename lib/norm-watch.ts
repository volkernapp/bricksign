import { normMetadataUncached } from "./boe";
import { all, ensureSchema, newId, one, run, runResult } from "./db";
import { getAppEnv } from "./env";

/**
 * Phase 1 of the normative watch: a curated catalogue of the consolidated BOE
 * norms the templates rely on, checked once a day for derogation and for a new
 * `fecha_actualizacion`. No client notifications are produced here.
 */

export interface NormSeed {
  id: string;
  slug: string;
  titulo: string;
  articulos: string[];
  plantillas: string[];
}

export const NORM_SEEDS: NormSeed[] = [
  {
    id: "BOE-A-1994-26003",
    slug: "lau",
    titulo: "Ley 29/1994, de 24 de noviembre, de Arrendamientos Urbanos",
    articulos: ["6", "9", "12", "14", "17", "18", "20", "21", "36", "37"],
    plantillas: ["arrendamiento_vivienda", "arrendamiento_temporal", "arrendamiento_habitacion", "arras"],
  },
  {
    id: "BOE-A-2023-12203",
    slug: "ley-12-2023-vivienda",
    titulo: "Ley 12/2023, de 24 de mayo, por el derecho a la vivienda",
    articulos: [],
    plantillas: [
      "arrendamiento_vivienda",
      "arrendamiento_temporal",
      "arrendamiento_habitacion",
      "arras",
      "encargo_venta",
    ],
  },
  {
    id: "BOE-A-2019-3108",
    slug: "rdl-7-2019",
    titulo: "Real Decreto-ley 7/2019, de 1 de marzo, de medidas urgentes en materia de vivienda y alquiler",
    articulos: [],
    plantillas: ["arrendamiento_vivienda", "arrendamiento_temporal", "arrendamiento_habitacion"],
  },
  {
    id: "BOE-A-2024-26685",
    slug: "ira-ine",
    titulo:
      "Resolución de 18 de diciembre de 2024, del INE, por la que se define el índice de referencia para la actualización anual de los contratos de arrendamiento de vivienda",
    articulos: [],
    plantillas: ["arrendamiento_vivienda", "arrendamiento_temporal", "arrendamiento_habitacion"],
  },
  {
    id: "BOE-A-1889-4763",
    slug: "codigo-civil",
    titulo: "Real Decreto de 24 de julio de 1889 por el que se publica el Código Civil",
    articulos: ["1445", "1454", "1504", "1542", "1709"],
    plantillas: ["arras", "encargo_venta"],
  },
  {
    id: "BOE-A-1960-10906",
    slug: "propiedad-horizontal",
    titulo: "Ley 49/1960, de 21 de julio, sobre propiedad horizontal",
    articulos: ["9", "17"],
    plantillas: ["arrendamiento_vivienda", "arrendamiento_habitacion", "arras", "encargo_venta"],
  },
  {
    id: "BOE-A-2013-5941",
    slug: "ley-4-2013-alquiler",
    titulo:
      "Ley 4/2013, de 4 de junio, de medidas de flexibilización y fomento del mercado del alquiler de viviendas",
    articulos: [],
    plantillas: ["arrendamiento_vivienda", "arras", "encargo_venta"],
  },
  {
    id: "BOE-A-2019-3814",
    slug: "ley-5-2019-credito",
    titulo: "Ley 5/2019, de 15 de marzo, reguladora de los contratos de crédito inmobiliario",
    articulos: [],
    plantillas: ["arras"],
  },
  {
    id: "BOE-A-1991-628",
    slug: "ley-3-1991-competencia",
    titulo: "Ley 3/1991, de 10 de enero, de Competencia Desleal",
    articulos: [],
    plantillas: ["encargo_venta"],
  },
  {
    id: "BOE-A-2018-16673",
    slug: "lopdgdd",
    titulo:
      "Ley Orgánica 3/2018, de 5 de diciembre, de Protección de Datos Personales y garantía de los derechos digitales",
    articulos: [],
    plantillas: [
      "arrendamiento_vivienda",
      "arrendamiento_temporal",
      "arrendamiento_habitacion",
      "arras",
      "encargo_venta",
    ],
  },
];

export interface NormRow {
  id: string;
  slug: string;
  titulo: string;
  rango: string | null;
  departamento: string | null;
  ambito: string | null;
  url_html: string | null;
  url_eli: string | null;
  estado: string | null;
  vigente: number;
  fecha_publicacion: string | null;
  fecha_vigencia: string | null;
  fecha_actualizacion: string | null;
  estatus_derogacion: string | null;
  estatus_anulacion: string | null;
  articulos: string;
  plantillas: string;
  activa: number;
  position: number;
  ultima_comprobacion: string | null;
  ultimo_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface NormRunRow {
  id: string;
  trigger: string;
  actor: string | null;
  status: string;
  started_at: string;
  finished_at: string | null;
  checked: number;
  changed: number;
  errors: number;
  detail: string | null;
}

export interface NormChangeRow {
  id: string;
  norm_id: string;
  run_id: string | null;
  kind: string;
  summary: string | null;
  before_value: string | null;
  after_value: string | null;
  created_at: string;
  norm_titulo?: string;
}

/** Seeds the catalogue; existing rows keep their history and last checks. */
export async function ensureNorms(): Promise<void> {
  await ensureSchema();
  const now = new Date().toISOString();
  for (const [index, seed] of NORM_SEEDS.entries()) {
    await run(
      `INSERT INTO norms (id, slug, titulo, articulos, plantillas, activa, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
      [
        seed.id,
        seed.slug,
        seed.titulo,
        JSON.stringify(seed.articulos),
        JSON.stringify(seed.plantillas),
        index + 1,
        now,
        now,
      ],
    );
  }
}

export async function listNorms(): Promise<NormRow[]> {
  await ensureNorms();
  return all<NormRow>(`SELECT * FROM norms ORDER BY position ASC, slug ASC`);
}

export async function lastRun(): Promise<NormRunRow | null> {
  await ensureSchema();
  return one<NormRunRow>(`SELECT * FROM norm_runs ORDER BY started_at DESC LIMIT 1`);
}

export async function recentRuns(limit = 10): Promise<NormRunRow[]> {
  await ensureSchema();
  return all<NormRunRow>(`SELECT * FROM norm_runs ORDER BY started_at DESC LIMIT ?`, [limit]);
}

export async function recentChanges(limit = 25): Promise<NormChangeRow[]> {
  await ensureSchema();
  return all<NormChangeRow>(
    `SELECT c.*, n.titulo AS norm_titulo
       FROM norm_changes c LEFT JOIN norms n ON n.id = c.norm_id
      ORDER BY c.created_at DESC LIMIT ?`,
    [limit],
  );
}

export async function normWatchToken(): Promise<string | null> {
  const env = await getAppEnv();
  const value = env.NORM_WATCH_TOKEN?.trim();
  return value || null;
}

/**
 * Best-effort daily check. Sites has no cron triggers, so the first request
 * after 20 h without a pass claims the run and finishes it in the background
 * (`waitUntil`). The manual button and the external scheduler keep working on
 * top of this; the DB claim prevents double passes.
 */
export async function maybeDailyCheck(): Promise<void> {
  const last = await lastRun();
  // Retry sooner after a failed pass, so a transient BOE outage does not leave
  // the catalogue unchecked for a whole day.
  const hours = last && (last.status === "error" || last.status === "interrupted") ? 1 : 20;
  const cutoff = new Date(Date.now() - hours * 3_600_000).toISOString();
  if (last && last.started_at > cutoff) return;

  const work = checkNorms({ trigger: "cron", actor: "auto" });
  try {
    const mod = await import("@opennextjs/cloudflare");
    const context = (await mod.getCloudflareContext({ async: true })) as {
      ctx?: { waitUntil?: (promise: Promise<unknown>) => void };
    };
    const waitUntil = context.ctx?.waitUntil;
    if (waitUntil) {
      waitUntil(work);
      return;
    }
  } catch {
    // Not running inside a Worker (next dev): fall through and await.
  }
  await work;
}

export interface NormCheckResult {
  ok: boolean;
  runId?: string;
  skipped?: "running";
  checked: number;
  changed: number;
  errors: number;
  status?: string;
  error?: string;
}

type ChangeDraft = { kind: string; summary: string; before: string | null; after: string | null };

function describeTimestamp(value: string | null | undefined): string {
  if (!value || value.length < 15) return value ?? "sin datos";
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)} ${value.slice(9, 11)}:${value.slice(11, 13)}`;
}

/**
 * Runs one pass over the catalogue. Sequential and idempotent: a run left
 * `running` for more than 15 minutes is considered interrupted and marked as
 * such, so a crashed invocation does not block tomorrow's check.
 */
export async function checkNorms(options: {
  trigger: "manual" | "cron";
  actor?: string | null;
  limit?: number;
}): Promise<NormCheckResult> {
  await ensureNorms();
  const startedAt = new Date().toISOString();
  const staleBefore = new Date(Date.now() - 15 * 60_000).toISOString();

  const runId = newId("nrun");
  // A crash can leave a run stuck in `running`; release it before claiming.
  await run(
    `UPDATE norm_runs SET status = 'interrupted', finished_at = ? WHERE status = 'running' AND started_at <= ?`,
    [startedAt, staleBefore],
  );
  // Atomic claim: the partial unique index allows a single `running` row, so
  // two concurrent invocations cannot both start a pass.
  let claimed = 0;
  try {
    const claim = await runResult(
      `INSERT INTO norm_runs (id, trigger, actor, status, started_at, checked, changed, errors)
       SELECT ?, ?, ?, 'running', ?, 0, 0, 0
        WHERE NOT EXISTS (SELECT 1 FROM norm_runs WHERE status = 'running')`,
      [runId, options.trigger, options.actor ?? null, startedAt],
    );
    claimed = Number(claim.meta?.changes ?? 0);
  } catch {
    // Lost the race against the partial unique index.
    claimed = 0;
  }
  if (claimed === 0) {
    return { ok: false, skipped: "running", checked: 0, changed: 0, errors: 0, error: "Ya hay una comprobación en curso." };
  }

  const rows = await all<NormRow>(
    `SELECT * FROM norms WHERE activa = 1 ORDER BY position ASC, slug ASC LIMIT ?`,
    [options.limit && options.limit > 0 ? options.limit : 100],
  );

  let checked = 0;
  let changed = 0;
  let errors = 0;
  const detail: Array<{ id: string; slug: string; result: string; error?: string }> = [];

  for (const norm of rows) {
    const now = new Date().toISOString();
    try {
      const meta = await normMetadataUncached(norm.id);
      if (!meta) throw new Error("El BOE no devolvió metadatos para esta norma");
      if (!meta.id) throw new Error("El BOE devolvió metadatos sin identificador");

      const changes: ChangeDraft[] = [];
      const baseline = Boolean(norm.ultima_comprobacion);

      if (baseline) {
        if (Boolean(norm.vigente) !== meta.vigente) {
          changes.push({
            kind: meta.vigente ? "reactivacion" : "derogacion",
            summary: meta.vigente
              ? "La norma vuelve a figurar como vigente en el BOE."
              : `El BOE marca la norma como no vigente${meta.estatus_derogacion === "S" ? " (derogada)" : ""}.`,
            before: norm.vigente ? "vigente" : "no vigente",
            after: meta.vigente ? "vigente" : "no vigente",
          });
        }
        if (norm.fecha_actualizacion && meta.fecha_actualizacion && meta.fecha_actualizacion !== norm.fecha_actualizacion) {
          changes.push({
            kind: "modificacion",
            summary: "El texto consolidado tiene una nueva fecha de actualización en el BOE.",
            before: describeTimestamp(norm.fecha_actualizacion),
            after: describeTimestamp(meta.fecha_actualizacion),
          });
        }
        if (norm.estado && meta.estado && meta.estado !== norm.estado) {
          changes.push({
            kind: "estado",
            summary: "Cambia el estado de consolidación de la norma.",
            before: norm.estado,
            after: meta.estado,
          });
        }
      }

      for (const change of changes) {
        await run(
          `INSERT INTO norm_changes (id, norm_id, run_id, kind, summary, before_value, after_value, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [newId("nchg"), norm.id, runId, change.kind, change.summary, change.before, change.after, now],
        );
      }

      await run(
        `UPDATE norms SET titulo = ?, rango = ?, departamento = ?, ambito = ?, url_html = ?, url_eli = ?,
           estado = ?, vigente = ?, fecha_publicacion = ?, fecha_vigencia = ?, fecha_actualizacion = ?,
           estatus_derogacion = ?, estatus_anulacion = ?, ultima_comprobacion = ?, ultimo_error = NULL,
           updated_at = ?
         WHERE id = ?`,
        [
          meta.titulo,
          meta.rango || null,
          meta.departamento || null,
          meta.ambito || null,
          meta.url_html || null,
          meta.url_eli,
          meta.estado || null,
          meta.vigente ? 1 : 0,
          meta.fecha_publicacion || null,
          meta.fecha_vigencia || null,
          meta.fecha_actualizacion || null,
          meta.estatus_derogacion || null,
          meta.estatus_anulacion || null,
          now,
          now,
          norm.id,
        ],
      );

      checked += 1;
      changed += changes.length;
      detail.push({ id: norm.id, slug: norm.slug, result: changes.length ? `cambios:${changes.length}` : "sin cambios" });
    } catch (error) {
      errors += 1;
      const message = error instanceof Error ? error.message : "Error desconocido al consultar el BOE";
      await run(`UPDATE norms SET ultima_comprobacion = ?, ultimo_error = ?, updated_at = ? WHERE id = ?`, [
        now,
        message.slice(0, 300),
        now,
        norm.id,
      ]);
      detail.push({ id: norm.id, slug: norm.slug, result: "error", error: message });
    }
  }

  const status = errors === 0 ? "ok" : checked > 0 ? "parcial" : "error";
  await run(
    `UPDATE norm_runs SET status = ?, finished_at = ?, checked = ?, changed = ?, errors = ?, detail = ? WHERE id = ?`,
    [status, new Date().toISOString(), checked, changed, errors, JSON.stringify(detail), runId],
  );

  return { ok: status === "ok", runId, checked, changed, errors, status };
}

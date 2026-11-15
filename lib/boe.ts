import { all, one, run } from "./db";

const BOE_BASE = "https://www.boe.es/datosabiertos/api/legislacion-consolidada";

export interface BoeNorm {
  id: string;
  titulo: string;
  rango: string;
  departamento: string;
  ambito: string;
  fecha_publicacion: string;
  fecha_publicacion_label: string;
  /** `YYYYMMDDThhmmssZ`: when the consolidated record was last refreshed. */
  fecha_actualizacion: string;
  fecha_actualizacion_label: string;
  fecha_vigencia: string;
  estado: string;
  vigente: boolean;
  estatus_derogacion: string;
  estatus_anulacion: string;
  url_html: string;
  url_eli: string | null;
}

interface RawNorm {
  identificador?: string;
  titulo?: string;
  rango?: { texto?: string };
  departamento?: { texto?: string };
  ambito?: { texto?: string };
  fecha_publicacion?: string;
  fecha_actualizacion?: string;
  fecha_vigencia?: string;
  estatus_derogacion?: string;
  estatus_anulacion?: string;
  estado_consolidacion?: { texto?: string };
  vigencia_agotada?: string;
  url_html_consolidada?: string;
  url_eli?: string;
}

function formatBoeDate(value?: string): string {
  if (!value || value.length < 8) return "";
  const year = value.slice(0, 4);
  const month = value.slice(4, 6);
  const day = value.slice(6, 8);
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}

/** "20261113T084105Z" → "13 nov 2026, 08:41" (fecha de actualización del consolidado). */
function formatBoeTimestamp(value?: string): string {
  if (!value || value.length < 15) return "";
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  });
}

function mapNorm(raw: RawNorm): BoeNorm {
  return {
    id: raw.identificador ?? "",
    titulo: raw.titulo ?? "(sin título)",
    rango: raw.rango?.texto ?? "",
    departamento: raw.departamento?.texto ?? "",
    ambito: raw.ambito?.texto ?? "Estatal",
    fecha_publicacion: raw.fecha_publicacion ?? "",
    fecha_publicacion_label: formatBoeDate(raw.fecha_publicacion),
    fecha_actualizacion: raw.fecha_actualizacion ?? "",
    fecha_actualizacion_label: formatBoeTimestamp(raw.fecha_actualizacion),
    fecha_vigencia: raw.fecha_vigencia ?? "",
    estado: raw.estado_consolidacion?.texto ?? "",
    vigente: raw.vigencia_agotada !== "S",
    estatus_derogacion: raw.estatus_derogacion ?? "",
    estatus_anulacion: raw.estatus_anulacion ?? "",
    url_html: raw.url_html_consolidada ?? "",
    url_eli: raw.url_eli ?? null,
  };
}

async function cached<T>(key: string, ttlMinutes: number, load: () => Promise<T>): Promise<T> {
  try {
    const row = await one<{ body: string; fetched_at: string }>(
      `SELECT body, fetched_at FROM legislation_cache WHERE cache_key = ?`,
      [key],
    );
    if (row) {
      const age = Date.now() - Date.parse(row.fetched_at);
      if (Number.isFinite(age) && age < ttlMinutes * 60_000) {
        return JSON.parse(row.body) as T;
      }
    }
  } catch {
    // cache is optional
  }
  const fresh = await load();
  try {
    await run(
      `INSERT INTO legislation_cache (cache_key, body, fetched_at) VALUES (?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at`,
      [key, JSON.stringify(fresh), new Date().toISOString()],
    );
  } catch {
    // ignore cache writes
  }
  return fresh;
}

async function boeGet(path: string, accept = "application/json"): Promise<Response> {
  return fetch(`${BOE_BASE}${path}`, {
    headers: {
      Accept: accept,
      "User-Agent": "BrickSign/1.0 (+https://bricksign.es; contacto@bricksign.es)",
    },
    cache: "no-store",
  });
}

/** Search consolidated legislation through the official BOE open-data API. */
export async function searchLegislation(query: string, limit = 25): Promise<BoeNorm[]> {
  const clean = query.trim();
  if (!clean) return recentLegislation(limit);
  return cached(`search:${clean.toLowerCase()}:${limit}`, 360, async () => {
    const params = new URLSearchParams({ limit: String(Math.min(limit, 100)), offset: "0" });
    params.set("query", clean);
    let response = await boeGet(`?${params.toString()}`);
    if (!response.ok) {
      // The free-text parameter is known to fail for some queries: retry without it.
      params.delete("query");
      response = await boeGet(`?${params.toString()}`);
      if (!response.ok) throw new Error(`BOE API HTTP ${response.status}`);
      const json = (await response.json()) as { data?: RawNorm[] };
      const needle = clean.toLowerCase();
      return (json.data ?? [])
        .map(mapNorm)
        .filter((norm) => norm.titulo.toLowerCase().includes(needle))
        .slice(0, limit);
    }
    const json = (await response.json()) as { data?: RawNorm[] };
    return (json.data ?? []).map(mapNorm);
  });
}

export async function recentLegislation(limit = 25): Promise<BoeNorm[]> {
  return cached(`recent:${limit}`, 180, async () => {
    const response = await boeGet(`?limit=${Math.min(limit, 100)}&offset=0`);
    if (!response.ok) throw new Error(`BOE API HTTP ${response.status}`);
    const json = (await response.json()) as { data?: RawNorm[] };
    return (json.data ?? []).map(mapNorm);
  });
}

export async function normMetadata(id: string): Promise<BoeNorm | null> {
  const safeId = id.replace(/[^A-Za-z0-9-]/g, "");
  if (!safeId) return null;
  return cached(`norm:${safeId}`, 720, async () => {
    const response = await boeGet(`/id/${safeId}/metadatos`);
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: RawNorm[] | RawNorm };
    const raw = Array.isArray(json.data) ? json.data[0] : json.data;
    return raw ? mapNorm(raw) : null;
  });
}

/**
 * Metadata straight from the BOE, bypassing the 12 h cache. The normative watch
 * has to see today's `fecha_actualizacion`, not yesterday's cached copy.
 */
export async function normMetadataUncached(id: string): Promise<BoeNorm | null> {
  const safeId = id.replace(/[^A-Za-z0-9-]/g, "");
  if (!safeId) return null;
  const response = await boeGet(`/id/${safeId}/metadatos`);
  if (!response.ok) throw new Error(`BOE API HTTP ${response.status}`);
  const json = (await response.json()) as { data?: RawNorm[] | RawNorm };
  const raw = Array.isArray(json.data) ? json.data[0] : json.data;
  return raw ? mapNorm(raw) : null;
}

/** Consolidated text of a norm, converted from the BOE XML blocks to plain text. */
export async function normText(id: string, maxChars = 60_000): Promise<string> {
  const safeId = id.replace(/[^A-Za-z0-9-]/g, "");
  if (!safeId) return "";
  const body = await cached(`text:${safeId}`, 1440, async () => {
    const response = await boeGet(`/id/${safeId}/texto`, "application/xml");
    if (!response.ok) return "";
    return response.text();
  });
  if (!body) return "";
  return body
    .replace(/<\/(p|bloque|titulo|h[1-6])>/g, "\n\n")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#13;/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxChars);
}

export const CURATED_QUERIES: Array<{ label: string; query: string; note: string }> = [
  {
    label: "Ley de Arrendamientos Urbanos (LAU)",
    query: "Ley 29/1994 Arrendamientos Urbanos",
    note: "Régimen de arrendamiento de vivienda y de uso distinto.",
  },
  {
    label: "Ley de Propiedad Horizontal",
    query: "Ley 49/1960 Propiedad Horizontal",
    note: "Obligaciones de la comunidad y estatutos aplicables a pisos.",
  },
  {
    label: "Código Civil · arras y compraventa",
    query: "Código Civil arras compraventa",
    note: "Arts. 1445, 1454 y 1504 aplicables a las arras.",
  },
  {
    label: "Ley 12/2023 por el derecho a la vivienda",
    query: "Ley 12/2023 derecho a la vivienda",
    note: "Zonas tensionadas y límites de actualización de rentas.",
  },
  {
    label: "Ley 5/2019 de crédito inmobiliario",
    query: "Ley 5/2019 contratos de crédito inmobiliario",
    note: "Condiciones de la financiación hipotecaria en las arras.",
  },
  {
    label: "RGPD y LOPDGDD",
    query: "Reglamento UE 2016/679 protección de datos",
    note: "Información y bases jurídicas del anexo de privacidad.",
  },
];

export async function legislationStats(): Promise<{ cached: number }> {
  const row = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM legislation_cache`);
  return { cached: Number(row?.n ?? 0) };
}

export async function cachedQueriesCount(): Promise<number> {
  const rows = await all<{ cache_key: string }>(
    `SELECT cache_key FROM legislation_cache ORDER BY fetched_at DESC LIMIT 50`,
  );
  return rows.length;
}

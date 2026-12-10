import { getAppEnv } from "./env";

/**
 * API REST del CRM (Volkern). El alta busca por email y teléfono antes de
 * crear, así que un email repetido actualiza el lead en vez de duplicarlo.
 * La clave vive en Sites → Secrets: nunca en el navegador ni en el repositorio.
 */
export const VOLKERN_API_URL = "https://volkern.app/api";

export interface VolkernLead {
  nombre: string;
  email: string;
  telefono?: string;
  empresa?: string;
  notas?: string;
  contextoProyecto?: string;
}

/**
 * Cuerpo del alta. Sin `estado`: al crear, el CRM pone «nuevo»; al actualizar
 * un email que ya existe, no mueve la etapa del lead.
 */
export function volkernLeadBody(lead: VolkernLead): Record<string, unknown> {
  return {
    nombre: lead.nombre,
    email: lead.email,
    ...(lead.telefono ? { telefono: lead.telefono } : {}),
    ...(lead.empresa ? { empresa: lead.empresa } : {}),
    canal: "web",
    etiquetas: ["bricksign", "plan-business"],
    ...(lead.notas ? { notas: lead.notas } : {}),
    ...(lead.contextoProyecto ? { contextoProyecto: lead.contextoProyecto } : {}),
  };
}

/** Solo dice si hay clave en este entorno; nunca la devuelve. */
export async function volkernConfigured(): Promise<boolean> {
  const env = await getAppEnv();
  return Boolean(env.VOLKERN_API_KEY);
}

function detail(payload: Record<string, unknown> | null): string | null {
  for (const key of ["error", "message"]) {
    const value = payload?.[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 300);
  }
  return null;
}

/**
 * Crea el lead en el CRM. Devuelve el error ya listo para enseñarlo: la ruta
 * responde 503 si falta la clave (por ejemplo, en el entorno de preview).
 */
export async function createVolkernLead(
  lead: VolkernLead,
): Promise<{ ok: boolean; error?: string }> {
  const env = await getAppEnv();
  const apiKey = env.VOLKERN_API_KEY;
  if (!apiKey) {
    return { ok: false, error: "El CRM no está conectado en este entorno." };
  }

  try {
    const response = await fetch(`${VOLKERN_API_URL}/leads`, {
      method: "POST",
      // Sin límite, un CRM lento deja la petición colgada hasta que la corta la
      // plataforma: el usuario ve un error de red y no sabe si el lead entró.
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(volkernLeadBody(lead)),
    });

    const text = await response.text();
    let payload: Record<string, unknown> | null = null;
    try {
      const parsed = text ? (JSON.parse(text) as unknown) : null;
      payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      return {
        ok: false,
        error: detail(payload) ?? `El CRM respondió con un error ${response.status}.`,
      };
    }
    if (text && !payload) {
      // Un 2xx que no es JSON (desafío del CDN, página de error) no confirma
      // nada: darlo por bueno perdía el lead en silencio.
      return { ok: false, error: "El CRM no devolvió una respuesta válida." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "No se pudo contactar con el CRM." };
  }
}

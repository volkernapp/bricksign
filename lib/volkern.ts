import { getAppEnv } from "./env";

/**
 * Servidor MCP del CRM (Volkern). El JSON-RPC viaja por HTTP POST y la clave
 * vive en Sites → Secrets: nunca en el navegador ni en el repositorio.
 */
export const VOLKERN_MCP_URL = "https://volkern.app/mcp";

/** Herramienta que crea (o actualiza, si el email ya existe) un lead. */
const CREATE_LEAD_TOOL = "volkern_create_lead";

export interface VolkernLead {
  nombre: string;
  email: string;
  telefono?: string;
  empresa?: string;
  notas?: string;
  contextoProyecto?: string;
}

export function volkernLeadArguments(lead: VolkernLead): Record<string, unknown> {
  return {
    nombre: lead.nombre,
    email: lead.email,
    ...(lead.telefono ? { telefono: lead.telefono } : {}),
    ...(lead.empresa ? { empresa: lead.empresa } : {}),
    canal: "web",
    estado: "nuevo",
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

interface JsonRpcResponse {
  result?: {
    isError?: boolean;
    content?: Array<{ type?: string; text?: string }>;
  } | null;
  error?: { message?: string };
}

function errorText(payload: JsonRpcResponse | null): string {
  const content = payload?.result?.content?.find((item) => typeof item.text === "string");
  return content?.text?.slice(0, 300) ?? "El CRM rechazó la solicitud.";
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
    const response = await fetch(VOLKERN_MCP_URL, {
      method: "POST",
      // Sin límite, un CRM lento deja la petición colgada hasta que la corta la
      // plataforma: el usuario ve un error de red y no sabe si el lead entró.
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: `bricksign-${crypto.randomUUID()}`,
        method: "tools/call",
        params: { name: CREATE_LEAD_TOOL, arguments: volkernLeadArguments(lead) },
      }),
    });

    const payload = (await response.json().catch(() => null)) as JsonRpcResponse | null;
    if (!response.ok) {
      return { ok: false, error: `El CRM respondió con un error ${response.status}.` };
    }
    if (!payload) {
      // Un 200 que no es JSON-RPC (desafío del CDN, página de error, cuerpo
      // vacío) no confirma nada: darlo por bueno perdía el lead en silencio.
      return { ok: false, error: "El CRM no devolvió una respuesta válida." };
    }
    if (payload.error) {
      return { ok: false, error: payload.error.message ?? "El CRM rechazó la solicitud." };
    }
    if (payload.result?.isError) {
      return { ok: false, error: errorText(payload) };
    }
    if (!payload.result || typeof payload.result !== "object") {
      return { ok: false, error: "El CRM no confirmó la creación del lead." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "No se pudo contactar con el CRM." };
  }
}

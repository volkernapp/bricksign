import { authenticateApiKey, json } from "@/lib/api-keys";
import { createDraft } from "@/lib/contract-service";
import { CONTRACT_TYPES, getContractType } from "@/lib/contracts";
import { searchLegislation } from "@/lib/boe";
import { tenantPlan, tenantDb } from "@/lib/tenants";
import type { ContractTypeId } from "@/lib/tenant-db";

export const dynamic = "force-dynamic";

const PROTOCOL_VERSION = "2025-06-18";

const TOOLS = [
  {
    name: "create_contract_draft",
    description:
      "Crea un contrato inmobiliario en borrador con los datos aportados. Devuelve el id del contrato y su huella SHA-256.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: CONTRACT_TYPES.map((type) => type.id),
          description: "Modelo de contrato.",
        },
        data: {
          type: "object",
          additionalProperties: { type: "string" },
          description:
            "Datos del formulario guiado (nombres, NIF, dirección del inmueble, renta, fechas…). Usa list_contract_types para ver los campos.",
        },
      },
      required: ["type", "data"],
    },
  },
  {
    name: "list_contracts",
    description: "Lista los contratos del espacio de trabajo con su estado y fecha.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 100 },
        status: { type: "string", enum: ["draft", "pending_signature", "signed", "cancelled"] },
      },
    },
  },
  {
    name: "get_contract",
    description: "Devuelve un contrato con sus datos, su hash y sus firmas registradas.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "search_legislation",
    description: "Busca normativa consolidada en la API oficial del BOE.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Texto a buscar, p. ej. «arrendamientos urbanos»." },
        limit: { type: "integer", minimum: 1, maximum: 50 },
      },
      required: ["query"],
    },
  },
  {
    name: "list_contract_types",
    description: "Lista los modelos de contrato disponibles y los campos de cada formulario.",
    inputSchema: { type: "object", properties: {} },
  },
];

type JsonRpcRequest = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

function rpcResult(id: string | number | null | undefined, result: unknown) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, result });
}

function rpcError(id: string | number | null | undefined, code: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
}

export async function GET(request: Request) {
  const auth = await authenticateApiKey(request);
  return json({
    name: "bricksign-mcp",
    protocolVersion: PROTOCOL_VERSION,
    transport: "http-json-rpc",
    authenticated: Boolean(auth),
    tools: TOOLS.map((tool) => tool.name),
    usage: "POST JSON-RPC 2.0 with Authorization: Bearer <api key>",
  }, auth ? 200 : 401);
}

export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth) return rpcError(null, -32001, "Clave de API no válida o revocada.");
  const plan = await tenantPlan(auth.tenant);
  if (!plan.api_access) return rpcError(null, -32003, "El plan actual no incluye acceso MCP.");

  let body: JsonRpcRequest;
  try {
    body = (await request.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, "JSON no válido.");
  }

  const { id, method, params = {} } = body;

  if (method === "initialize") {
    return rpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "bricksign", version: "1.0.0", title: "BrickSign · contratos inmobiliarios" },
      instructions:
        "Crea contratos inmobiliarios guiados (arrendamiento de vivienda, alquiler de habitación, uso temporal, arras y encargo de venta). Consulta list_contract_types para conocer los campos obligatorios y search_legislation para verificar normativa del BOE.",
    });
  }

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return new Response(null, { status: 202 });
  }

  if (method === "ping") return rpcResult(id, {});

  if (method === "tools/list") return rpcResult(id, { tools: TOOLS });

  if (method === "tools/call") {
    const name = String((params as { name?: string }).name ?? "");
    const args = ((params as { arguments?: Record<string, unknown> }).arguments ?? {}) as Record<string, unknown>;
    const db = tenantDb(auth.tenant);

    try {
      if (name === "create_contract_draft") {
        const typeId = String(args.type ?? "");
        if (!getContractType(typeId)) {
          return rpcResult(id, {
            content: [{ type: "text", text: `Modelo no válido: ${typeId}` }],
            isError: true,
          });
        }
        const result = await createDraft({
          tenant: auth.tenant,
          plan,
          userSub: `api:${auth.key.id}`,
          userName: auth.key.name,
          typeId: typeId as ContractTypeId,
          data: (args.data as Record<string, unknown>) ?? {},
        });
        if (!result.ok) {
          return rpcResult(id, {
            content: [
              {
                type: "text",
                text: JSON.stringify({ error: result.error, field_errors: result.errors ?? {} }, null, 2),
              },
            ],
            isError: true,
          });
        }
        const contract = result.contractId ? await db.get(result.contractId) : null;
        return rpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  id: result.contractId,
                  status: contract?.status,
                  title: contract?.title,
                  doc_hash: contract?.doc_hash,
                  review_path: `/app/contratos/${result.contractId}`,
                },
                null,
                2,
              ),
            },
          ],
        });
      }

      if (name === "list_contracts") {
        const limit = Math.min(Number(args.limit ?? 20) || 20, 100);
        const contracts = await db.list(limit);
        const status = typeof args.status === "string" ? args.status : null;
        const filtered = status ? contracts.filter((contract) => contract.status === status) : contracts;
        return rpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                filtered.map((contract) => ({
                  id: contract.id,
                  type: contract.type,
                  status: contract.status,
                  title: contract.title,
                  created_at: contract.created_at,
                  signed_at: contract.signed_at,
                })),
                null,
                2,
              ),
            },
          ],
        });
      }

      if (name === "get_contract") {
        const contract = await db.get(String(args.id ?? ""));
        if (!contract) {
          return rpcResult(id, { content: [{ type: "text", text: "Contrato no encontrado." }], isError: true });
        }
        const signatures = await db.listSignatures(contract.id);
        return rpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  id: contract.id,
                  type: contract.type,
                  status: contract.status,
                  title: contract.title,
                  data: JSON.parse(contract.data),
                  doc_hash: contract.doc_hash,
                  immutable: Boolean(contract.immutable),
                  signatures: signatures.map((signature) => ({
                    signer: signature.signer_name,
                    email: signature.signer_email,
                    provider: signature.provider,
                    hash: signature.hash,
                    signed_at: signature.completed_at,
                  })),
                },
                null,
                2,
              ),
            },
          ],
        });
      }

      if (name === "search_legislation") {
        const results = await searchLegislation(String(args.query ?? ""), Number(args.limit ?? 10) || 10);
        return rpcResult(id, {
          content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
        });
      }

      if (name === "list_contract_types") {
        return rpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                CONTRACT_TYPES.map((type) => ({
                  id: type.id,
                  label: type.label,
                  description: type.description,
                  fields: type.sections.flatMap((section) =>
                    section.fields.map((field) => ({
                      name: field.name,
                      label: field.label,
                      required: Boolean(field.required),
                      type: field.type,
                    })),
                  ),
                })),
                null,
                2,
              ),
            },
          ],
        });
      }

      return rpcResult(id, { content: [{ type: "text", text: `Herramienta desconocida: ${name}` }], isError: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error ejecutando la herramienta";
      return rpcResult(id, { content: [{ type: "text", text: message }], isError: true });
    }
  }

  return rpcError(id, -32601, `Método no soportado: ${method ?? "desconocido"}`);
}
